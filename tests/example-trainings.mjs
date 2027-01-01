// Our own trainings, from the pages about planning: /app?training=<name>. They open like the
// session of a coach and say whose they are, and "Change this training" makes them the
// coach's own, without touching what the coach has already.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/example-trainings.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { attempt } from './lib/why.mjs';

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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
const same = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);

let browser;
const SCREENS = {
  'smallest phone': [320, 568], iPhone: [390, 664], 'Android phone': [412, 780], iPad: [820, 1106], 'iPad on its side': [1180, 746], Duo: [951, 586], 'Duo, older': [938, 660],
  'iPhone on its side': [750, 343], 'smallest phone on its side': [568, 320], computer: [1440, 900],
};
const own = (id, name, courtId) => ({ id, name, courtId, tags: '', notes: '', positions: 2, ts: id, objects: [], tokens: [{ team: 'blue', label: '1', pct: [0.3, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.4] }] });
const MINE = { id: 9, ts: 9, name: 'My Tuesday', target: 45, plays: [{ kind: 'warmup', name: 'Tag', duration: 10 }, { kind: 'game', name: 'First to 7', duration: 35 }] };
const DRAFT = { id: null, name: 'Half done', target: 60, plays: [{ kind: 'talk', name: 'Hello', duration: 3 }] };
// Somebody without an account; plan: 'isPro' for who has Pro.
async function open(size, address, { plan = '', sessions = [], draft, before = () => {}, board = '.player-token' } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null && !sessionStorage.seeded) localStorage.setItem(k, v); sessionStorage.seeded = '1'; },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', cd_board_hint: '1', courtdraw_sessions_guest: JSON.stringify(sessions), ...(draft && { courtdraw_session_draft_guest: JSON.stringify(draft) }) });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  await before(ctx); const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  page.plan = plan; await page.goto(BASE + address); await ready(page);
  return { ctx, page };
}
async function ready(page) { await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInKnown); await page.waitForTimeout(150); await page.evaluate(p => { if (p) state[p] = true; }, page.plan); }
async function visit(size, name = 'futsal-pivot', o) { const v = await open(size, `/app?training=${name}`, o); await v.page.locator('#session-cover.open').waitFor(); return v; }
const press = (page, q) => (typeof q === 'string' ? page.locator(q) : q)[page.viewportSize().width === 1440 ? 'click' : 'tap']();
const cover = page => page.evaluate(() => { const c = document.getElementById('session-cover'), t = (e, q) => e.querySelector(q)?.textContent.trim() || ''; return { from: t(c, '.sc-from'), name: t(c, 'h2'), sum: t(c, '.sc-sum'), blocks: [...c.querySelectorAll('.sc-list li')].map(l => [t(l, '.sc-name'), parseInt(t(l, '.sc-min'), 10), t(l, '.sc-note')]) }; });
const building = page => page.locator('#modal-session.open.building').waitFor();
const built = page => page.evaluate(() => ({ title: document.querySelector('.sb-title').value, names: [...document.querySelectorAll('.sb-block')].map(b => b.querySelector('input.sb-name')?.value || b.querySelector('span.sb-name').textContent), line: document.querySelector('.sb-copy').hidden ? '' : document.querySelector('.sb-copy span').textContent, left: document.querySelector('.sb-left').textContent, sport: document.querySelector('.sb-sport').value }));
const kept = page => page.evaluate(() => [JSON.parse(localStorage.courtdraw_sessions_guest || '[]').map(s => s.name), JSON.parse(localStorage.courtdraw_session_draft_guest || 'null')?.name ?? null]);
const ask = page => page.evaluate(() => { const a = document.querySelector('.sc-ask'); return a.hidden ? null : [a.querySelector('p').textContent, ...[...a.querySelectorAll('button')].map(b => b.textContent)]; });
const TRAININGS = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/example-trainings.json'), 'utf8'));
const nameOf = p => p.name || LIBRARY.find(l => l.id === p.libraryId).name, SPORT = { tennis: 'Tennis', basketball: 'Basketball', football: 'Football', volleyball: 'Volleyball', futsal: 'Futsal', netball: 'Netball' };
const LINE = 'This is a copy of the example. Change what you like.', PIVOT = TRAININGS['futsal-pivot'];

for (const [name, t] of Object.entries(TRAININGS)) test(`${name}: it opens by its short address, says that it is ours, is 60 minutes and starts`, async () => {
  assert(t.target === 60 && t.plays.reduce((n, p) => n + p.duration, 0) === 60, 'minutes'); for (const p of t.plays) assert(p.kind || LIBRARY.some(l => l.id === p.libraryId && l.sport === SPORT[name.split('-')[0]]), `no play ${p.libraryId}`);
  const { ctx, page } = await visit('iPhone', name), c = await cover(page);
  same([c.from, c.name, c.sum], ['Example training from CourtDraw', t.name, '7 blocks · 60 min'], 'the first lines'); same(c.blocks.map(b => b.slice(0, 2)), t.plays.map(p => [nameOf(p), p.duration]), 'blocks'); same(c.blocks.map(b => b[2]), t.plays.map(p => p.note || ''), 'notes');
  await press(page, '.sc-start'); await page.locator('#session-run.open').waitFor(); same(await page.textContent('#session-run .sr-name'), nameOf(t.plays[0]), 'the first block'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('it is nobody’s coach: not in the list as theirs, and the board is there when it is closed', async () => {
  const { ctx, page } = await visit('iPhone'); await page.reload(); await ready(page); await page.locator('#session-cover.open').waitFor();
  await press(page, '.sc-close:not(.sc-print)'); await page.waitForFunction(() => !document.querySelector('#session-cover.open')); same([await page.evaluate(() => [localStorage.courtdraw_coach_session ?? null, location.search, state.courtId])], [[null, '', 'futsal']], 'after it');
  await page.evaluate(() => openSessionBuilder()); await page.locator('#modal-session.open').waitFor(); same(await page.locator('.from-coach').count(), 0, 'from a coach'); await page.reload(); await ready(page); await page.waitForTimeout(400); same(await page.locator('#session-cover.open').count(), 0, 'it came back'); await ctx.close();
});
for (const size of ['iPhone', 'computer']) test(`${size}: “Change this training” is a copy in the builder, kept with the first change and free to save`, async () => {
  const { ctx, page } = await visit(size); await press(page, '.sc-change'); await building(page); same(await built(page), { title: PIVOT.name, names: PIVOT.plays.map(nameOf), line: LINE, left: 'Full', sport: 'Futsal' }, 'builder');
  same([await kept(page), await page.evaluate(() => [location.search, document.querySelectorAll('#session-cover.open').length])], [[[], null], ['', 0]], 'nothing is kept yet');
  await page.reload(); await ready(page); await building(page); same(await built(page), { title: PIVOT.name, names: PIVOT.plays.map(nameOf), line: LINE, left: 'Full', sport: 'Futsal' }, 'after a reload');
  await press(page, page.locator('.sb-out').nth(4)); same([(await built(page)).line, (await built(page)).left, await kept(page)], ['', '8 min left', [[], PIVOT.name]], 'after a change'); await press(page, '.sb-save'); await page.waitForFunction(() => !document.querySelector('#modal-session.building'));
  same(await kept(page), [[PIVOT.name], null], 'saved'); same(await page.evaluate(() => JSON.parse(localStorage.courtdraw_sessions_guest)[0].plays.map(p => p.libraryId || p.kind)), PIVOT.plays.filter((_, i) => i !== 4).map(p => p.libraryId || p.kind), 'its blocks'); same(await page.locator('.pw-open, #modal-paywall.open').count(), 0, 'a paywall'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('saved without a change it is theirs too, and “Start empty” is an empty one', async () => {
  const a = await visit('iPhone'); await press(a.page, '.sc-change'); await building(a.page); await press(a.page, '.sb-save'); await a.page.waitForFunction(() => !document.querySelector('#modal-session.building')); same(await kept(a.page), [[PIVOT.name], null], 'saved'); await a.ctx.close();
  for (const o of [{}, { plan: 'isPro', sessions: [MINE] }]) { const b = await visit('iPhone', 'volleyball-attack', o); await press(b.page, '.sc-change'); await building(b.page); await press(b.page, '.sb-copy button'); await b.page.waitForTimeout(150); same(await built(b.page), { title: '', names: [], line: '', left: '60 min left', sport: 'Volleyball' }, 'empty'); await b.ctx.close(); }
});
test('who has the free one keeps it: what it says, “Open my training” and “See Pro”', async () => {
  const before = JSON.stringify([MINE]), { ctx, page } = await visit('iPhone', 'futsal-pivot', { sessions: [MINE] }); await press(page, '.sc-change'); await page.locator('.sc-ask').waitFor();
  same(await ask(page), ['You have your free training. With Pro you keep as many as you like.', 'Open my training', 'See Pro'], 'what it says'); assert(await page.evaluate(() => document.activeElement.classList.contains('sc-ask')), 'the focus'); assert(await page.locator('.sc-start').isVisible(), 'it can still be started');
  await press(page, page.locator('.sc-ask button', { hasText: 'See Pro' })); await page.locator('#modal-paywall.open').waitFor(); const top = await page.evaluate(() => { const r = document.querySelector('#modal-paywall .pw-cta-primary').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#modal-paywall'); }); assert(top, 'the window lies under the training');
  await page.evaluate(() => closeModal('modal-paywall')); await press(page, page.locator('.sc-ask button', { hasText: 'Open my training' })); await page.locator('#modal-session.open').waitFor(); await page.waitForTimeout(200); same(await page.locator('#modal-session .session-row-name').allTextContents(), ['My Tuesday'], 'the list'); same([await page.evaluate(() => localStorage.courtdraw_sessions_guest), await page.locator('#session-cover.open').count()], [before, 0], 'theirs'); await ctx.close();
});
test('one that is not finished is not lost: they choose, and only then the copy takes its place', async () => {
  const a = await visit('iPhone', 'futsal-pivot', { draft: DRAFT }); await press(a.page, '.sc-change'); await a.page.locator('.sc-ask').waitFor(); same((await ask(a.page)).slice(1), ['Go on with mine', 'Change this one'], 'the choice'); same(await kept(a.page), [[], 'Half done'], 'kept');
  await press(a.page, page1(a, 'Go on with mine')); await building(a.page); same((await built(a.page)).names, ['Hello'], 'theirs'); await a.ctx.close();
  const b = await visit('iPhone', 'futsal-pivot', { draft: DRAFT }); await press(b.page, '.sc-change'); await b.page.locator('.sc-ask').waitFor(); await press(b.page, page1(b, 'Change this one')); await building(b.page); same((await built(b.page)).title, PIVOT.name, 'the copy'); await b.ctx.close();
});
const page1 = ({ page }, words) => page.locator('.sc-ask button', { hasText: words });
for (const plan of ['isPro', 'isClub']) test(`${plan}: it is simply a new one beside the others`, async () => {
  const { ctx, page } = await visit('computer', 'basketball-layup', { plan, sessions: [MINE] }); await press(page, '.sc-change'); await building(page); await press(page, '.sb-save'); await page.waitForFunction(() => !document.querySelector('#modal-session.building')); same(await kept(page), [['My Tuesday', 'Pass, cut, layup'], null], 'both'); await ctx.close();
});
test('after the last block the same button is there', async () => {
  const { ctx, page } = await visit('iPhone'); await press(page, '.sc-start'); await page.locator('#session-run.open').waitFor(); for (let i = 0; i < 7; i++) { await press(page, '.sr-next'); await page.waitForTimeout(60); }
  same(await page.textContent('.sr-bar.makes .sr-next span'), 'Change this training', 'the button'); await press(page, '.sr-next'); await building(page); same((await built(page)).title, PIVOT.name, 'builder'); await ctx.close();
});
for (const size of Object.keys(SCREENS)) test(`${size}: both buttons are in sight, and so is the answer`, async () => {
  const { ctx, page } = await visit(size, 'tennis-doubles', { sessions: [MINE] }), [w, h] = SCREENS[size]; const fits = async (what, list) => { const r = await page.evaluate(() => ({ b: [...document.querySelectorAll('#session-cover button, .sc-ask')].filter(b => b.offsetWidth).map(b => { const r = b.getBoundingClientRect(); return [b.textContent.slice(0, 20), r.x, r.y, r.right, r.bottom, b.scrollWidth - b.clientWidth]; }), l: document.querySelector('.sc-list').clientHeight }));
    for (const [n, x, y, x2, y2, over] of r.b) assert(x >= 0 && y >= 0 && x2 <= w && y2 <= h && y2 - y >= 44 && over <= 1, `${what}: ${n} ${[x, y, x2, y2, over]}`); assert(r.l >= list, `${what}: the list has ${r.l}`); };
  await fits('first', 90); await press(page, '.sc-change'); await page.locator('.sc-ask').waitFor(); await fits('asked', 60); await ctx.close();
});
for (const name of Object.keys(TRAININGS)) test(`${name}: on paper it is one page, with a drawing of every play`, async () => {
  const { ctx, page } = await visit('computer', name), [sheet] = await Promise.all([ctx.waitForEvent('page'), press(page, '.sc-print')]); await sheet.locator('main li').first().waitFor();
  same([await sheet.locator('main li').count(), await sheet.locator('main li svg').count()], [7, 3], 'blocks and drawings'); await sheet.setViewportSize({ width: 718, height: 900 }); await sheet.emulateMedia({ media: 'print' }); const high = await sheet.evaluate(() => document.querySelector('main').getBoundingClientRect().height) * 25.4 / 96; assert(high <= 251, `${high} mm high`);
  if (browser.browserType().name() === 'chromium') for (const format of ['A4', 'Letter']) same(((await sheet.pdf({ format, margin: { top: '10mm', bottom: '10mm', left: '10mm', right: '10mm' } })).toString('latin1').match(/\/Type \/Page\b/g) || []).length, 1, `pages on ${format}`); await ctx.close();
});
test('a name that is not there, or no connection: it says so and the board is open', async () => {
  for (const [name, before] of [['nothing-here'], ['constructor'], ['futsal-pivot', ctx => ctx.route('**/example-trainings.json', r => r.abort())]]) { const { ctx, page } = await open('iPhone', `/app?training=${name}`, { before }); await page.waitForFunction(() => /did not open/.test(document.querySelector('#toast')?.textContent)); same(await page.evaluate(() => [location.search, !!window.sharedSession, document.querySelectorAll('#session-cover.open').length]), ['', false, 0], name); await ctx.close(); }
});

const wanted = tests.filter(t => !process.argv[2] || t.name.includes(process.argv[2]));
let passed = 0, failed = 0;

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
      const wrong = await attempt(t, engine, browser);
      if (wrong) { console.log(`  ✗ [${engine}] ${t.name}\n      ${wrong}`); failed++; } else { console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
