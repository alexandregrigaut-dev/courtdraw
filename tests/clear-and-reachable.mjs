// Every window can be used with a keyboard and a screen reader, pages can be
// enlarged, and a failure says what is true and what to do.
//
// The real page in Chromium and WebKit, Firebase and our server replaced by stubs.
//
// Run: node tests/clear-and-reachable.mjs [part of a test name]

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
let browser;
const KNOWN = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), pwa_banner_dismissed: '1', cd_welcomed: '1', courtdraw_free_court: 'padel', cd_guest_note: '1' };
/** `server` answers our own addresses; `block` is a part of an address that does not load. */
async function open({ size = { width: 390, height: 760 }, storage = {}, to = '/app' } = {}) {
  const phone = size.width < 1000, ctx = await browser.newContext({ viewport: size, screen: size, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (v !== null && localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { ...KNOWN, ...storage });
  const net = { block: null, server: null };
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => net.server ? net.server(r) : r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  await ctx.route(/tactics-library\.js/, r => net.block ? r.abort() : r.fallback());
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const go = async () => { await page.goto(BASE + to); await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome); await page.waitForTimeout(300); };
  return { ctx, page, net, go };
}
const user = page => page.evaluate(() => { window.__currentUser = { uid: 'u1', getIdToken: async () => 'x' }; state.isPro = true; });
const toast = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.innerText : ''; });
const says = (page, re) => page.waitForFunction(re => new RegExp(re, 'i').test(document.getElementById('toast').innerText), re.source);

const WINDOWS = {
  'choose a sport': [() => openCourtPicker(), 'modal-court-picker'], 'plans': [() => openPaywall(), 'modal-paywall'],
  'saved plays': [() => openLibrary(), 'modal-library'], 'clear': [() => confirmClear(), 'modal-confirm'],
  'save': [() => openModal('modal-save-quick'), 'modal-save-quick'], 'welcome': [() => openModal('modal-welcome'), 'modal-welcome'],
  'training': [() => openModal('modal-session'), 'modal-session'], 'library': [() => openCommunityLibrary(), 'community-library-modal'],
};
test('every window has a name, takes the focus, keeps it and gives it back', async () => {
  const { ctx, page, go } = await open({ size: { width: 1280, height: 760 } }); await go(); const wrong = [];
  for (const [name, [show, id]] of Object.entries(WINDOWS)) {
    await page.focus('#btn-theme'); await page.evaluate(show); await page.waitForTimeout(80);
    const at = () => page.evaluate(id => { const w = document.getElementById(id), d = w.matches('[role=dialog]') ? w : w.querySelector('[role=dialog]');
      return { inside: w.contains(document.activeElement), modal: d?.getAttribute('aria-modal'), label: d?.getAttribute('aria-label') || '' }; }, id);
    const first = await at();
    if (!first.inside) wrong.push(`${name}: the focus stays behind it`);
    if (first.modal !== 'true' || first.label.trim().length < 4) wrong.push(`${name}: ${JSON.stringify(first)}`);
    for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 70; i++) { await page.keyboard.press(key); if (!(await at()).inside) { wrong.push(`${name}: ${key} leaves it`); break; } }
    // Escape leads from the welcome to the list of sports.
    if (name === 'welcome') await page.evaluate(() => closeModal('modal-welcome')); else await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    const back = await page.evaluate(() => document.activeElement.id);
    if (back !== 'btn-theme') wrong.push(`${name}: afterwards the focus is on "${back}"`);
  }
  assert(!wrong.length, wrong.join(' | '));
  await ctx.close();
});

test('a window that opens another one gives the focus back at the end; the account menu does too', async () => {
  const { ctx, page, go } = await open({ size: { width: 1280, height: 760 } }); await go();
  await page.focus('#btn-theme'); await page.evaluate(() => openLibrary()); await page.waitForTimeout(80);
  await page.evaluate(() => { closeModal('modal-library'); openPaywall(); }); await page.waitForTimeout(80);
  assert(await page.evaluate(() => document.getElementById('modal-paywall').contains(document.activeElement)), 'the second window has no focus');
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  assert(await page.evaluate(() => document.activeElement.id) === 'btn-theme', 'the focus is lost');
  await user(page); await page.focus('#btn-account'); await page.keyboard.press('Enter'); await page.waitForTimeout(80);
  assert(await page.evaluate(() => document.getElementById('account-menu').contains(document.activeElement)), 'the menu has no focus');
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  assert(await page.evaluate(() => document.activeElement.id) === 'btn-account', 'the menu does not give it back');
  await ctx.close();
});

test('a Pro field opens the Pro window for a tap and for typing, not for Tab', async () => {
  const { ctx, page, go } = await open({ size: { width: 1280, height: 760 } }); await go();
  const shown = () => page.evaluate(() => ['modal-feature-preview', 'modal-paywall'].some(id => document.getElementById(id).classList.contains('open')));
  await page.evaluate(() => openLibrary()); await page.focus('#library-search');
  for (let i = 0; i < 40 && await page.evaluate(() => document.activeElement.id) !== 'tactic-notes-input'; i++) await page.keyboard.press('Tab');
  assert(await page.evaluate(() => document.activeElement.id) === 'tactic-notes-input' && !await shown(), 'Tab opened it, or did not reach the field');
  await page.keyboard.press('a'); await page.waitForTimeout(80);
  assert(await shown(), 'typing does not open it');
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  assert(!await shown() && await page.evaluate(() => document.getElementById('modal-library').classList.contains('open')), 'Escape closes the window on top first');
  await page.click('#tactic-notes-input'); await page.waitForTimeout(80);
  assert(await shown(), 'a tap does not open it');
  await ctx.close();
});

test('the keys of the board do nothing behind the library', async () => {
  const { ctx, page, go } = await open({ size: { width: 1280, height: 760 } }); await go();
  await page.evaluate(() => { setTool('arrow'); openCommunityLibrary(); }); await page.waitForTimeout(80);
  await page.keyboard.press('e');
  assert(await page.evaluate(() => state.tool) === 'arrow', 'the eraser is chosen behind the window');
  await ctx.close();
});

test('messages are read out, every page can be enlarged, and Upgrade is large enough to tap', async () => {
  const { ctx, page, go } = await open(); await go();
  assert(await page.getAttribute('#toast', 'role') === 'status', 'a message is not read out');
  const locked = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).filter(f => /user-scalable=no|maximum-scale/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  assert(!locked.length, `cannot be enlarged: ${locked}`);
  const b = await page.locator('#pro-badge').boundingBox();
  assert(b.height >= 24, `Upgrade is ${b.height} high`);
  await ctx.close();
});

test('the name of a button holds the words on it', async () => {
  const { ctx, page, go } = await open({ size: { width: 820, height: 1180 } }); await go();
  const wrong = () => page.evaluate(() => [...document.querySelectorAll('button[aria-label], a[aria-label]')].filter(e => e.offsetHeight && getComputedStyle(e).visibility === 'visible').map(e => [e.innerText.replace(/[^\p{L}\p{N} ]/gu, '').trim(), e.getAttribute('aria-label')])
    .filter(([seen, name]) => /\p{L}{2}/u.test(seen) && !name.toLowerCase().includes(seen.toLowerCase().split('  ')[0])).map(x => x.join(' / ')));
  await page.evaluate(() => _showPtChrome());
  const out = await wrong(); await page.click('#toolbar-pin-btn'); out.push(...await wrong());
  await page.goto(BASE + '/football-tactics-board/index.html'); out.push(...await wrong());
  assert(!out.length, out.join(' | '));
  await ctx.close();
});

test('the plays of the library did not load: it says so, and Try again loads them', async () => {
  const { ctx, page, net, go } = await open(); net.block = true; await go();
  await page.evaluate(() => openCommunityLibrary());
  const grid = page.locator('#community-lib-grid');
  await page.locator('#community-library-modal').getByText(/did not load/i).waitFor();
  assert(!/No plays match/.test(await grid.innerText()), 'it blames the filter');
  net.block = false;
  await page.locator('#community-library-modal').getByRole('button', { name: 'Try again' }).click();
  await page.waitForFunction(() => /Padel/i.test(document.getElementById('community-lib-grid').innerText) && document.getElementById('community-lib-failed').hidden);
  await ctx.close();
});

const COACH = { id: 'coach-play', name: 'By a coach', authorName: 'coach_anna', sport: 'Padel', courtId: 'padel', objects: [], phases: [], currentPhase: 0, saveCount: 0, tokens: [{ team: 'blue', label: 'A', pct: [0.4, 0.5] }] };
const COACHES = r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [COACH], total: 1, tactics: [{ ...COACH, _firestoreId: 'x' }] }) });
const BROKEN = r => r.fulfill({ status: 500, body: 'Internal error: {}' });
test('the plays of coaches, or of the club, did not load: the others stay, and Try again loads them', async () => {
  for (const club of [false, true]) {
    const { ctx, page, net, go } = await open(); await go(); net.server = BROKEN;
    if (club) { await user(page); await page.evaluate(() => { state.isClub = true; commLibState.tab = 'club'; }); }
    await page.evaluate(() => openCommunityLibrary());
    const grid = page.locator('#community-lib-grid'), note = page.locator('#community-library-modal').getByText(/did not load/i);
    await note.waitFor();
    if (club) assert(!/No club plays yet/.test(await grid.innerText()), 'it says that the club has none');
    else assert(await grid.locator('.comm-card, [data-play], button').count() > 1, 'our own plays are gone');
    net.server = COACHES;
    await page.locator('#community-library-modal').getByRole('button', { name: 'Try again' }).click();
    if (!club) await page.evaluate(() => commSelectSport('Padel'));   // ours come first, theirs in their sport
    await grid.getByText('By a coach').first().waitFor();
    assert(!await note.isVisible(), 'the message stays');
    await ctx.close();
  }
});

test('a link to a play while the server fails: it does not say that the play is gone', async () => {
  const { ctx, page, net, go } = await open({ to: '/app?play=coach-play' }); net.server = BROKEN; await go();
  await says(page, /did not load/);
  assert(!/no longer here/i.test(await toast(page)), await toast(page));
  net.server = COACHES;
  await page.click('#toast-cta-btn');
  await page.waitForFunction(() => /By a coach/.test(document.body.innerText));
  await ctx.close();
});

test('publishing fails: no words of the server, unless they are for the coach', async () => {
  const { ctx, page, net, go } = await open(); await go(); await user(page);
  const publish = () => page.evaluate(() => { publishCommunityPlay({ name: 'n', courtId: 'padel' }); });
  net.server = BROKEN; await publish(); await says(page, /not published/);
  assert(!/internal|\{/i.test(await toast(page)), await toast(page));
  net.server = r => r.abort(); await publish(); await page.waitForTimeout(200);
  assert(/not published.*connection/is.test(await toast(page)), await toast(page));
  net.server = r => r.fulfill({ status: 413, body: 'This play is too large to publish.' }); await publish();
  await says(page, /too large to publish/);
  await ctx.close();
});

test('the billing page gives no answer: they are told after a while, and Try again works', async () => {
  const { ctx, page, net, go } = await open(); await page.clock.install(); await page.goto(BASE + '/app'); await page.waitForFunction(() => document.querySelector('.player-token')).catch(() => {});
  let asked = 0; net.server = r => { if (/portal/.test(r.request().url())) asked++; };
  await user(page); await page.evaluate(() => { openBillingPortal(); }); await page.waitForTimeout(150);
  await page.clock.runFor(8000);
  assert(/opening/i.test(await toast(page)), `while it waits: "${await toast(page)}"`);
  await page.clock.runFor(8000);
  assert(/billing page did not open/i.test(await toast(page)), `afterwards: "${await toast(page)}"`);
  await page.click('#toast-cta-btn'); await page.waitForTimeout(150);
  assert(asked === 2, `asked ${asked} times`);
  await ctx.close();
});

test('clearing several steps says that the steps go too', async () => {
  const { ctx, page, go } = await open(); await go(); await user(page);
  const asks = () => page.evaluate(() => { confirmClear(); const t = document.querySelector('#modal-confirm .confirm-body p').textContent; closeModal('modal-confirm'); return t; });
  assert(/players stay/i.test(await asks()) && !/phase/i.test(await asks()), await asks());
  await page.evaluate(() => { addPhase(); addPhase(); });
  assert(/all 3 steps/i.test(await asks()), await asks());
  await ctx.close();
});

test('on a touch screen every text field has letters of 16px, so an iPhone does not zoom in, and all of it still fits', async () => {
  const small = page => page.evaluate(() => [...document.querySelectorAll('input, select, textarea')]
    .filter(e => !['range', 'file', 'color', 'checkbox', 'radio'].includes(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.id || e.outerHTML.slice(0, 60)));
  const wide = await open({ size: { width: 1280, height: 800 } }); await wide.go();
  assert((await small(wide.page)).includes('library-search'), 'a computer keeps its smaller letters'); await wide.ctx.close();
  const { ctx, page, go } = await open({ size: { width: 360, height: 640 } }); await go();
  await user(page);
  // What sticks out of the window to the side, or is cut?
  const out = id => page.evaluate(id => {
    const w = document.getElementById(id), wrong = [];
    for (const e of w.querySelectorAll('input, select, textarea, button, label, h2, h3')) {
      const b = e.getBoundingClientRect(); if (!b.width || e.closest('[data-scrolls], .filter-row')) continue;
      if (b.left < -0.5 || b.right > innerWidth + 0.5) wrong.push(`${e.id || e.textContent.trim().slice(0, 20)} from ${Math.round(b.left)} to ${Math.round(b.right)}`);
    }
    for (const e of w.querySelectorAll('*')) if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY) && getComputedStyle(e).overflowX !== 'hidden' && getComputedStyle(e).flexWrap !== 'nowrap') wrong.push(`${e.id || e.className} scrolls to the side`);
    return wrong.join(', ');
  }, id);
  assert(!(await small(page)).length, `smaller: ${await small(page)}`);
  await page.evaluate(() => openModal('modal-save-quick')); await page.waitForTimeout(300);
  assert(!(await out('modal-save-quick')), `save: ${await out('modal-save-quick')}`);
  await page.evaluate(() => { closeModal('modal-save-quick'); document.getElementById('tactic-name-input').value = 'Corner 1'; saveTactic(); openLibrary(); }); await page.waitForTimeout(300);
  assert(!(await out('modal-library')), `library: ${await out('modal-library')}`);
  assert(!(await small(page)).length, `smaller with a play in the library: ${await small(page)}`);
  await page.evaluate(() => { closeModal('modal-library'); openSessionBuilder(); }); await page.locator('#modal-session.open').waitFor(); await page.evaluate(() => openNewSession()); await page.locator('#session-build-view').waitFor(); await page.waitForTimeout(300);
  assert(await page.locator('#session-build-view input:visible, #session-build-view select:visible').count() && !(await small(page)).length, `smaller in a training session: ${await small(page)}`);
  assert(!(await out('modal-session')), `training: ${await out('modal-session')}`);
  await ctx.close();
});

test('the club dashboard: the same 16px on a touch screen', async () => {
  const { ctx, page } = await open({ to: '/club-admin.html' }); await page.goto(BASE + '/club-admin.html', { waitUntil: 'domcontentloaded' });
  const sizes = await page.evaluate(() => [...document.querySelectorAll('input[type=text], input[type=url], select, textarea')].map(e => [e.id, parseFloat(getComputedStyle(e).fontSize)]));
  assert(sizes.length >= 3 && sizes.every(s => s[1] >= 16), JSON.stringify(sizes)); await ctx.close();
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
