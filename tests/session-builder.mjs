// Training sessions, second version: a session of plays, ready-made ones as well, and
// blocks without a drawing, each with minutes and a note, against a target.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/session-builder.mjs [part of a test name]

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
// Two plays of the coach's own, and a session from before with both of them.
const own = (id, name, courtId) => ({ id, name, courtId, tags: '', notes: '', positions: 2, ts: id, objects: [{ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[300, 300], [500, 200]] }],
  tokens: [{ team: 'blue', label: '1', pct: [0.3, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.4] }] });
const PLAYS = [own(11, 'Thumbs up', 'basketball_half'), own(12, 'Serve and stay', 'tennis_singles')];
const OLD = { id: 5, name: 'Monday', plays: [{ tacticId: 11, duration: 10 }, { tacticId: 12, duration: 0 }], ts: 1000 };
async function open(size = 'computer', { address = '/app?court=basketball_half', plan = 'isPro', theme = 'dark', sessions = [], storage = {}, before = () => {} } = {}) {
  const [width, height] = SCREENS[size] || size, touch = width < 1300;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', cd_board_hint: '1', courtdraw_theme: theme,
      courtdraw_tactics_guest: JSON.stringify(PLAYS), courtdraw_sessions_guest: JSON.stringify(sessions), ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  await before(ctx); const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.asked = []; page.on('pageerror', e => page.wrong.push(e.message)); page.on('request', r => page.asked.push(new URL(r.url()).pathname));
  page.plan = plan; await page.goto(BASE + address); await started(page);
  return { ctx, page };
}
async function started(page) {
  await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInKnown); await page.waitForTimeout(150);
  await page.evaluate(p => { if (p) state[p] = true; }, page.plan);
}
const again = async (page, address = '/app?court=basketball_half') => { await page.goto(BASE + address); await started(page); };
const press = (page, q) => (typeof q === 'string' ? page.locator(q) : q)[page.viewportSize().width > 1300 ? 'click' : 'tap']();
const list = async page => { await page.evaluate(() => openSessionBuilder()); await page.locator('#modal-session.open').waitFor(); };
const fresh = async page => { await list(page); await press(page, '#session-list-view .btn-accent'); await page.locator('#session-build-view').waitFor(); };
const adding = page => page.evaluate(() => !!document.querySelector('.sb-add').getClientRects().length);
const toAdd = async page => { if (!await adding(page)) await press(page, '.sb-more'); };
const toPlan = async page => { if (await page.locator('.sb-done').isVisible()) await press(page, '.sb-done'); };
const add = async (page, name) => { await toAdd(page); await press(page, page.getByRole('button', { name: new RegExp('^Add ' + name) }).first()); };
const names = page => page.locator('.sb-block').evaluateAll(l => l.map(e => e.querySelector('.sb-name').value ?? e.querySelector('.sb-name').textContent));
const total = page => page.locator('.sb-total').evaluate(e => [e.querySelector('.sb-sum').textContent, e.querySelector('.sb-left').textContent]);
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('courtdraw_sessions_guest')));
const save = async page => { await toPlan(page); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); };
const found = page => page.locator('.sb-found .sb-play b').allTextContents();

// ── For everybody with Pro or Club ──
test('every coach with Pro gets the new window, without anything in the address, and the sessions from before are in it', async () => {
  for (const [plan, address] of [['isPro', '/app?court=basketball_half'], ['isClub', '/app'], ['isPro', '/app?preview=off&court=basketball_half']]) { const { ctx, page } = await open('iPhone', { address, plan, sessions: [OLD] }); await list(page); await page.locator('[title="Print or PDF"]').waitFor();
    same(await page.locator('.session-row button').evaluateAll(b => b.map(b => b.title)), ['Start training', 'Share by link', 'Print or PDF', 'Edit training', 'Delete training'], `${plan} ${address}`); await press(page, '[title="Edit training"]'); await page.locator('#session-build-view').waitFor(); same(await page.locator('.sb-name').allTextContents(), ['Thumbs up', 'Serve and stay'], 'plays'); assert(!await page.locator('#session-edit-view').isVisible(), 'the one from before'); await ctx.close(); }
});
test('a first session on a device that knows nothing, and two quick taps', async () => {
  const { ctx, page } = await open('iPhone', { address: '/app?court=basketball_half' }); await page.evaluate(() => { openSessionBuilder(); openSessionBuilder(); }); await page.locator('#modal-session.open').waitFor(); assert(/warm-up/.test(await page.locator('#session-list-body').innerText()), 'words'); await fresh(page); same(await page.locator('.sb-save').count(), 1, 'windows'); await ctx.close();
});
test('the small buttons of a session say what they do and to which one', async () => {
  const { ctx, page } = await open('iPhone', { sessions: [OLD, { ...OLD, id: 6, name: 'Cup "A" & <B>' }] }); await list(page); await page.locator('[title="Print or PDF"]').first().waitFor();
  for (const n of ['Monday', 'Cup "A" & <B>']) for (const say of [`Share ${n} by link`, `Print ${n} or save it as a PDF`, `Edit ${n}`, `Delete ${n}`]) same(await page.getByRole('button', { name: say, exact: true }).count(), 1, say);
  await press(page, page.getByRole('button', { name: 'Edit Monday', exact: true })); await page.locator('#session-build-view').waitFor(); same(await page.locator('.sb-title').inputValue(), 'Monday', 'the right one'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('a session made with the new blocks opens with everything', async () => {
  const s = { id: 9, name: 'New', target: 45, plays: [{ kind: 'water', name: 'Water break', duration: 2 }], ts: 9 }, { ctx, page } = await open('iPhone', { address: '/app?court=basketball_half', sessions: [OLD, s] }); await list(page);
  await press(page, page.locator('[title="Edit training"]').first()); await page.locator('#session-build-view').waitFor(); same(await names(page), ['Water break'], 'blocks'); await ctx.close();
});

test('a new session that arrives from the account while the window from before is open can be edited', async () => {
  const { ctx, page } = await open('iPhone', { address: '/app?court=basketball_half', sessions: [OLD] }); await list(page); await page.evaluate(() => { state.savedSessions.push({ id: 9, name: 'New', plays: [{ kind: 'talk', name: 'Talk', duration: 3 }], ts: 9 }); renderSessionList(); });
  await press(page, page.locator('[title="Edit training"]').first()); await page.locator('#session-build-view').waitFor(); same(await names(page), ['Talk'], 'blocks'); same(page.wrong, [], 'errors'); await ctx.close();
});

// ── Sessions from before ──
test('a session from before opens with its plays and minutes, and is kept as it was', async () => {
  const { ctx, page } = await open('iPhone', { sessions: [OLD] }); await list(page); assert(/^2 plays · 10 min · /.test(await page.locator('.session-row-meta').textContent()), 'the list');
  await press(page, '[title="Edit training"]'); await page.locator('#session-build-view').waitFor(); same(await names(page), ['Thumbs up', 'Serve and stay'], 'plays'); same(await page.locator('.sb-min').evaluateAll(l => l.map(i => i.value)), ['10', ''], 'minutes');
  same(await total(page), ['10', ''], 'total'); assert(await page.locator('.sb-target').inputValue() === '0', 'a target nobody chose'); await save(page);
  same((await kept(page)).map(({ ts, ...s }) => s), [{ id: 5, name: 'Monday', plays: OLD.plays }], 'kept'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('a play that was deleted says so and can be taken out', async () => {
  const { ctx, page } = await open('iPhone', { sessions: [{ ...OLD, plays: [{ tacticId: 99, duration: 5 }, OLD.plays[0]] }] }); await list(page); await press(page, '[title="Edit training"]'); same(await names(page), ['(deleted play)', 'Thumbs up'], 'plays');
  await press(page, page.getByRole('button', { name: 'Remove (deleted play)' })); same(await names(page), ['Thumbs up'], 'after'); await ctx.close();
});

// ── Building ──
test('ready-made plays come in with one tap: the sport of the court first, then any sport, or by name', async () => {
  const { ctx, page } = await open('iPhone'); await fresh(page); await toAdd(page); const of = s => LIBRARY.filter(p => p.sport === s).map(p => p.name);
  same(await page.locator('.sb-sport').inputValue(), 'Basketball', 'sport'); same(await found(page), ['Thumbs up', ...of('Basketball')], 'basketball, own plays first');
  await page.selectOption('.sb-sport', 'Tennis'); same(await found(page), ['Serve and stay', ...of('Tennis')], 'tennis'); await page.selectOption('.sb-sport', ''); assert((await found(page)).length === LIBRARY.length + 2, `${(await found(page)).length} plays`);
  await page.fill('.sb-search', 'pick'); assert((await found(page)).length && (await found(page)).every(n => /pick/i.test(n)), (await found(page)).join()); await page.fill('.sb-search', 'zzz'); assert(/No plays/.test(await page.locator('.sb-found').innerText()), 'nothing found'); await page.fill('.sb-search', '');
  await add(page, 'Flex Offense'); await add(page, 'Serve and stay'); await toPlan(page); same(await names(page), ['Flex Offense', 'Serve and stay'], 'in the session'); await save(page);
  const [s] = await kept(page); same(s.plays, [{ libraryId: 'basketball_flex', duration: 10 }, { tacticId: 12, duration: 10 }], 'kept'); same(s.target, 60, 'target'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('the whiteboard, the one court without plays of its own, shows all of them', async () => {
  const { ctx, page } = await open('iPhone'); await page.evaluate(() => { state.courtId = 'whiteboard'; }); await fresh(page); await toAdd(page); same([await page.evaluate(() => state.courtId), await page.locator('.sb-sport').inputValue()], ['whiteboard', ''], 'court and sport'); await ctx.close();
});
test('blocks without a drawing: five, and one with a name of its own', async () => {
  const { ctx, page } = await open('iPhone'); await fresh(page); for (const n of ['Warm-up', 'Water break', 'Game', 'Talk', 'Cool-down']) await add(page, n); await add(page, 'Own block'); await toPlan(page);
  const last = page.locator('.sb-block').last().locator('.sb-name'); await last.fill('<b>Shooting</b> contest'); same(await names(page), ['Warm-up', 'Water break', 'Game', 'Talk', 'Cool-down', '<b>Shooting</b> contest'], 'blocks');
  await save(page); const [s] = await kept(page); same(s.plays.map(p => p.name), await page.evaluate(() => state.savedSessions[0].plays.map(p => p.name)), 'names'); assert(s.plays.every(p => p.kind && !p.tacticId && p.duration > 0), JSON.stringify(s.plays));
  assert(/^6 blocks · \d+ min · /.test(await page.locator('.session-row-meta').textContent()), await page.locator('.session-row-meta').textContent()); assert(!await page.locator('#modal-session .sb-block b b').count(), 'a name became markup'); await ctx.close();
});
test('the total stands against the target: less, exactly, more', async () => {
  const { ctx, page } = await open('iPhone'); await fresh(page); await add(page, 'Warm-up'); await add(page, 'Flex Offense'); await toPlan(page); const min = page.locator('.sb-min');
  await min.nth(0).fill('12'); await min.nth(1).fill('30'); same(await total(page), ['42', '18 min left'], '42 of 60'); await page.selectOption('.sb-target', '45'); same(await total(page), ['42', '3 min left'], '42 of 45');
  await min.nth(1).fill('33'); same(await total(page), ['45', 'Full'], 'full'); await min.nth(1).fill('40'); same(await total(page), ['52', '7 min over'], 'over'); assert(await page.locator('.sb-total.over').count(), 'not marked'); await page.selectOption('.sb-target', '0'); same(await total(page), ['52', ''], 'no target'); await ctx.close();
});
test('minutes with the buttons: one by one up to five, then in fives', async () => {
  const { ctx, page } = await open('iPhone'); await fresh(page); await add(page, 'Water break'); await toPlan(page); const min = page.locator('.sb-min'), at = async (n, more) => { await min.fill(String(n)); await press(page, page.getByRole('button', { name: more ? /^More minutes/ : /^Fewer minutes/ })); return Number(await min.inputValue()); };
  same([await at(2, 1), await at(5, 1), await at(12, 1), await at(12, 0), await at(10, 0), await at(5, 0), await at(1, 0)], [3, 10, 15, 10, 5, 4, 1], 'steps'); await min.fill('-4'); await min.blur(); same(await min.inputValue(), '', 'less than nothing'); await ctx.close();
});
test('a short note stays with its block', async () => {
  const { ctx, page } = await open('iPhone'); await fresh(page); await add(page, 'Game'); await toPlan(page); await press(page, page.getByRole('button', { name: 'Note for Game' })); const note = page.locator('.sb-note'); assert(await note.evaluate(e => e === document.activeElement), 'not in the field');
  await note.fill('First to 7,\nlosers fetch the balls'); await save(page); same((await kept(page))[0].plays[0].note, 'First to 7,\nlosers fetch the balls', 'kept'); await press(page, '[title="Edit training"]'); assert(await note.isVisible() && /First to 7/.test(await note.inputValue()), 'not shown again'); await ctx.close();
});
test('the arrows move a block, and stay under the finger and the keyboard', async () => {
  const { ctx, page } = await open('computer'); await fresh(page); for (const n of ['Warm-up', 'Game', 'Talk']) await add(page, n); const up = n => page.getByRole('button', { name: `Move ${n} up` }), down = n => page.getByRole('button', { name: `Move ${n} down` });
  assert(await up('Warm-up').isDisabled() && await down('Talk').isDisabled(), 'past the end'); await up('Talk').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); same(await names(page), ['Talk', 'Warm-up', 'Game'], 'order');
  assert(await page.evaluate(() => document.activeElement.closest('.sb-block')?.querySelector('.sb-name').value === 'Talk'), 'the focus is lost'); await ctx.close();
});
for (const size of ['iPhone', 'computer', 'iPad']) test(`dragging a block to another place, ${size}`, async () => {
  const { ctx, page } = await open(size); await fresh(page); for (const n of ['Warm-up', 'Water break', 'Game', 'Talk']) await add(page, n); await toPlan(page);
  const drag = async (from, to, end = 'pointerup') => { const at = i => page.locator('.sb-grip').nth(i).evaluate(e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }), [x, y] = await at(from), [, y2] = await at(to);
    await page.evaluate(([x, y, y2, end]) => { const g = document.elementFromPoint(x, y), say = (type, y) => g.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y })); g.setPointerCapture = () => {}; say('pointerdown', y); for (let i = 1; i <= 8; i++) say('pointermove', y + (y2 - y) * i / 8 + Math.sign(y2 - y) * 4 * i / 8); say(end, y2); }, [x, y, y2, end]); };
  await page.locator('.sb-plan').evaluate(e => { e.scrollTop = 0; }); await drag(0, 2); same(await names(page), ['Water break', 'Game', 'Warm-up', 'Talk'], 'down'); await drag(2, 0); same(await names(page), ['Warm-up', 'Water break', 'Game', 'Talk'], 'back up');
  await drag(0, 2, 'pointercancel'); same(await names(page), ['Warm-up', 'Water break', 'Game', 'Talk'], 'a drag the phone took away'); same(page.wrong, [], 'errors'); await ctx.close();
});
// A real finger, as the browser gets it: the grip moves the block and the list stays, beside the grip the finger scrolls the list.
for (const size of ['iPhone', 'Android phone', 'Duo', 'iPad']) test(`a finger on the grip moves the block and not the list, ${size}`, async () => {
  if (browser.browserType().name() !== 'chromium') return;   // only there can a test put a finger on the glass
  const plays = Array.from({ length: 14 }, (_, i) => ({ kind: 'own', name: `Block ${i + 1}`, duration: 5 })), { ctx, page } = await open(size, { sessions: [{ id: 9, name: 'Long', plays, ts: 9 }] }); await list(page); await press(page, '[title="Edit training"]'); await page.locator('#session-build-view').waitFor();
  await page.evaluate(() => { window.taken = 0; document.addEventListener('pointercancel', () => { taken++; }, true); }); const cdp = await ctx.newCDPSession(page), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), top = () => page.locator('.sb-plan').evaluate(e => e.scrollTop);
  const middle = async (q, i) => { const b = await page.locator(q).nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, pull = async ([x, y], by, during) => { await finger('touchStart', x, y); for (let i = 1; i <= 12; i++) { await finger('touchMove', x, y + by * i / 12); await page.waitForTimeout(16); } await during?.(); await finger('touchEnd'); };
  const from = await middle('.sb-grip', 0), to = await middle('.sb-grip', 2); await pull(from, to[1] - from[1] + 6, async () => assert(await page.locator('.sb-block.held').count() === 1, 'the block is not held')); same((await names(page)).slice(0, 4), ['Block 2', 'Block 3', 'Block 1', 'Block 4'], 'down'); same(await top(), 0, 'the list moved');
  const a = await middle('.sb-grip', 2), b = await middle('.sb-grip', 0); await pull(a, b[1] - a[1] - 6); same((await names(page)).slice(0, 4), ['Block 1', 'Block 2', 'Block 3', 'Block 4'], 'back up'); same(await page.evaluate(() => taken), 0, 'the phone took the drag away');
  const c = await middle('.sb-name', 2); await pull(c, -90); await page.waitForFunction(() => document.querySelector('.sb-plan').scrollTop > 30); same((await names(page)).slice(0, 3), ['Block 1', 'Block 2', 'Block 3'], 'scrolling'); same(page.wrong, [], 'errors'); await ctx.close();
});
for (const slow of [false, true]) test(`with the mouse to the end of a long session: the list scrolls along${slow ? ', on a device that draws five pictures a second' : ''}`, async () => {
  const plays = Array.from({ length: 14 }, (_, i) => ({ kind: 'own', name: `Block ${i + 1}`, duration: 5 })), { ctx, page } = await open('computer', { sessions: [{ id: 9, name: 'Long', plays, ts: 9 }] }); await list(page); await page.click('[title="Edit training"]');
  if (slow) await page.evaluate(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 200); window.cancelAnimationFrame = clearTimeout; });
  const grip = await page.locator('.sb-grip').first().boundingBox(), b = await page.locator('.sb-plan').boundingBox(); await page.mouse.move(grip.x + 20, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 20, b.y + b.height - 10, { steps: 6 });
  await page.waitForFunction(() => { const p = document.querySelector('.sb-plan'); return p.scrollTop + p.clientHeight >= p.scrollHeight - 2; }); await page.waitForTimeout(100); await page.mouse.up(); same((await names(page)).slice(-2), ['Block 14', 'Block 1'], 'order'); same((await names(page))[0], 'Block 2', 'first'); await ctx.close();
});
test('a session without a name gets the day, one without a block is not kept', async () => {
  const { ctx, page } = await open('iPhone'); await fresh(page); await press(page, '.sb-save'); await page.waitForTimeout(200); same(await kept(page), [], 'an empty one'); assert(await page.locator('#session-build-view').isVisible(), 'left'); const day = await page.locator('.sb-title').getAttribute('placeholder'); assert(day.length > 8, day);
  await add(page, 'Game'); await save(page); same((await kept(page))[0].name, day, 'name'); await ctx.close();
});

// ── Nothing is lost ──
test('closing the window or the page keeps what was built, saving ends it', async () => {
  const { ctx, page } = await open('iPhone'); await fresh(page); await page.fill('.sb-title', 'Friday'); await add(page, 'Game'); await toPlan(page); await page.locator('.sb-min').fill('25'); await press(page, '#modal-session .modal-close');
  await list(page); same([await names(page), await page.inputValue('.sb-title')], [['Game'], 'Friday'], 'after closing'); await again(page); await list(page); same([await names(page), await page.inputValue('.sb-title'), await page.locator('.sb-min').inputValue()], [['Game'], 'Friday', '25'], 'after a reload');
  await save(page); await press(page, '#modal-session .modal-close'); await again(page); await list(page); assert(await page.locator('#session-list-view').isVisible(), 'the draft is still there'); same((await kept(page)).length, 1, 'sessions'); await ctx.close();
});
test('a change to a saved session goes on in the same one after a reload', async () => {
  const { ctx, page } = await open('iPhone', { sessions: [OLD, { ...OLD, id: 6, name: 'Other' }] }); await list(page); await press(page, page.locator('[title="Edit training"]').last()); await add(page, 'Talk'); await again(page); await list(page); await save(page);
  same((await kept(page)).map(s => [s.id, s.name, s.plays.length]), [[5, 'Monday', 3], [6, 'Other', 2]], 'sessions'); await ctx.close();
});
test('Back asks before it throws a change away, and not without one', async () => {
  const { ctx, page } = await open('iPhone', { sessions: [OLD] }); let asked = 0, yes = false; page.on('dialog', d => { asked++; yes ? d.accept() : d.dismiss(); }); await list(page); await press(page, '[title="Edit training"]'); await press(page, '.sb-back'); assert(!asked && await page.locator('#session-list-view').isVisible(), 'asked without a change');
  await press(page, '[title="Edit training"]'); await add(page, 'Game'); await toPlan(page); await press(page, '.sb-back'); assert(asked === 1 && await page.locator('#session-build-view').isVisible(), 'gone after No'); yes = true; await press(page, '.sb-back'); await page.locator('#session-list-view').waitFor();
  same((await kept(page))[0].plays, OLD.plays, 'the session'); await press(page, '#modal-session .modal-close'); await list(page); assert(await page.locator('#session-list-view').isVisible(), 'the draft came back'); await ctx.close();
});

// ── What is there already goes on with the new blocks ──
test('printing a session knows the new blocks', async () => {
  const s = { id: 9, name: 'New', target: 45, plays: [{ libraryId: 'basketball_flex', duration: 10, note: 'Slowly first' }, { kind: 'water', name: 'Water break', duration: 2 }, { tacticId: 11, duration: 8 }], ts: 9 }, { ctx, page } = await open('computer', { sessions: [s] }); await list(page);
  const [sheet] = await Promise.all([ctx.waitForEvent('page'), page.click('[title="Print or PDF"]')]); await sheet.locator('main li').first().waitFor(); await sheet.evaluate(() => document.querySelectorAll('figure, header').forEach(f => f.remove()));
  const text = (await sheet.locator('main').innerText()).replace(/\s+/g, ' ').trim(); same(text, '0′ 10 min Flex Offense Slowly first 10′ 2 min Water break 12′ 8 min Thumbs up Who was there Next time Pass Run Shot Your team The others', 'the page'); await ctx.close();
});
test('the plays did not load: it says so, and tries again', async () => {
  let down = true; const { ctx, page } = await open('iPhone', { before: c => c.route(/tactics-library\.js/, r => (down ? r.abort() : r.continue())) }); await fresh(page); await toAdd(page); same(await found(page), ['Thumbs up'], 'own plays'); down = false; await press(page, page.getByRole('button', { name: 'Try again' })); await page.waitForFunction(() => document.querySelectorAll('.sb-play').length > 5); await ctx.close();
});
test('the board keeps the scripts for a day without internet', async () => { const kept = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').match(/BOARD_FILES = \[[^\]]*/)[0]; for (const f of ['sessions', 'session-run', 'session-share', 'session-print', 'play-motion']) assert(kept.includes(`'/src/${f}.js'`), `${f} is not in sw.js`); });

// ── On every screen ──
for (const [size, [w, h]] of Object.entries(SCREENS)) test(`nothing cut off, every button large enough, ${size}`, async () => {
  for (const theme of w > 1400 || w === 320 ? ['dark', 'light'] : ['dark']) {
    const s = { id: 9, name: 'Tuesday', target: 60, ts: 9, plays: [{ libraryId: 'basketball_beat_zone', duration: 10, note: 'A note that is long enough for two lines on a small phone' }, { kind: 'warmup', name: 'Warm-up', duration: 10 }, { tacticId: 11, duration: 100 }] };
    const { ctx, page } = await open(size, { theme, sessions: [s] }); await list(page);
    const flaws = () => page.evaluate(() => { const win = document.querySelector('#modal-session .modal-sheet'), W = win.getBoundingClientRect(), out = []; if (W.left < 0 || W.right > innerWidth || W.top < 0 || W.bottom > innerHeight + 0.5) out.push('the window');
      for (const e of win.querySelectorAll('button, input, select, textarea')) { const b = e.getBoundingClientRect(); if (!b.width) continue; if (b.left < W.left - 0.5 || b.right > W.right + 0.5) out.push(`${e.className} from ${b.left} to ${b.right}`); if (b.height < 43.5 || b.width < 43.5) out.push(`${e.className || e.title} ${Math.round(b.width)}x${Math.round(b.height)}`); if (matchMedia('(pointer: coarse)').matches && e.matches('input, select, textarea') && parseFloat(getComputedStyle(e).fontSize) < 16) out.push(`${e.className} letters`); }
      for (const e of win.querySelectorAll('.sb-plan, .sb-add, .sb-body, .sb-head')) if (e.scrollWidth > e.clientWidth + 1) out.push(`${e.className} scrolls to the side`);
      for (const e of win.querySelectorAll('.sb-block')) { const B = e.getBoundingClientRect(); for (const x of e.querySelectorAll('button, input, textarea')) if (x.getBoundingClientRect().right > B.right || x.getBoundingClientRect().left < B.left) out.push(`${x.className} sticks out of its block`);
        const at = q => e.querySelector(q).getBoundingClientRect(); if (at('.sb-plusmin').left - at('.sb-min').right > 12 || at('.sb-min').left - at('.sb-less').right > 12) out.push('the buttons are away from their minutes'); const all = [...e.querySelectorAll('button, input, textarea, .sb-grip')].map(x => x.getBoundingClientRect()).filter(b => b.width); all.forEach((a, i) => all.slice(i + 1).forEach(b => { if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push('two on one place'); })); }
      return [...new Set(out)]; });
    same(await flaws(), [], `the list, ${theme}`); await press(page, '[title="Edit training"]'); await page.locator('.sb-block').first().waitFor(); same(await flaws(), [], `the session, ${theme}`);
    const room = await page.evaluate(() => document.querySelector('.sb-plan').clientHeight); assert(room >= (h < 400 ? 130 : 240), `${room} px for the blocks`); await toAdd(page); same(await flaws(), [], `adding, ${theme}`);
    assert(await page.locator('.sb-total').isVisible(), 'the total is away while adding'); await ctx.close();
  }
});
// The question about cookies stands above the window on a first visit, until it is answered.
test('on a first visit the window ends on the screen, below the question about cookies: Back, Add and Save can be pressed', async () => {
  for (const size of [[320, 568], [390, 664], [600, 900], [768, 1024], [820, 1180], [844, 390], [1366, 768], [1440, 900]]) {
    const { ctx, page } = await open(size, { plan: null, storage: { courtdraw_privacy_choice: '' } }); await page.evaluate(() => openSessionBuilder());
    await page.locator('#modal-session.open').waitFor(); if (!await page.locator('#session-build-view').isVisible()) await press(page, '#session-list-view .btn-accent'); await page.locator('#session-build-view').waitFor();
    const bad = () => page.evaluate(() => [...document.querySelectorAll('.sb-foot button')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) ? '' : `${b.textContent} from ${Math.round(r.top)} to ${Math.round(r.bottom)}`; }).filter(Boolean));
    assert(await page.evaluate(() => document.body.classList.contains('pc-on')), `${size}: no question`); same(await bad(), [], `${size}, the plan`);
    await add(page, 'Warm-up'); same(await bad(), [], `${size}, adding`); await toPlan(page); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same((await kept(page)).length, 1, `${size}: saved`);
    same(page.wrong, [], `${size}: errors`); await ctx.close();
  }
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
      const wrong = await attempt(t, engine, browser);
      if (wrong) { console.log(`  ✗ [${engine}] ${t.name}\n      ${wrong}`); failed++; } else { console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
