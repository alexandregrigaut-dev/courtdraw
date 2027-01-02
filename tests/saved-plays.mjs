// The plays saved on a device stay there: while the account's plan is still on
// its way, when it cannot be read, when somebody signs in halfway through a
// save, and with two tabs open.
//
// The real app in Chromium and WebKit. The account is simulated: its documents
// are in localStorage, and the plan answers when the test says so.
//
// Run: node tests/saved-plays.mjs [part of a test name]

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
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, u.pathname === '/app' ? 'courtdraw-app.html' : decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

// t_user: who is signed in. t_plan: their plan. t_answer: 'now', 'late' (when
// the test calls __answer()) or 'never' (an error). t_docs: their documents.
const FIREBASE = `
const none = () => ({}), at = (...a) => ({ path: a.filter(x => typeof x === 'string').join('/') }), ls = localStorage;
const user = () => { const u = ls.getItem('t_user'); return u ? { uid: u, email: u + '@example.test', getIdToken: async () => 'x' } : null; };
const docs = () => JSON.parse(ls.getItem('t_docs') || '{}');
const answer = async () => {
  const how = ls.getItem('t_answer') || 'now';
  if (how === 'never') throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
  if (how === 'late') await new Promise(r => (window.__waiting = window.__waiting || []).push(r));
};
window.__answer = () => { ls.setItem('t_answer', 'now'); (window.__waiting || []).splice(0).forEach(r => r()); };
const told = window.__told = window.__told || [];
window.__signInAs = u => { u ? ls.setItem('t_user', u) : ls.removeItem('t_user'); told.forEach(f => f(user())); };
export const initializeApp = none, getFirestore = none, doc = at, collection = at, arrayUnion = (...a) => a;
export const getAuth = () => ({ get currentUser() { return user(); }, authStateReady: async () => {} });
export const onAuthStateChanged = (a, f) => { told.push(f); setTimeout(() => f(user()), 0); return () => {}; };
export const getDoc = async d => { await answer(); const v = d.path.startsWith('users/') ? { plan: ls.getItem('t_plan') || 'free', username: 'coach_x' } : docs()[d.path]; return { exists: () => !!v, data: () => v }; };
export const getDocs = async d => { await answer(); const all = docs(), l = Object.keys(all).filter(k => k.startsWith(d.path + '/')).map(k => ({ id: k.split('/').pop(), data: () => all[k] })); return { docs: l, empty: !l.length, forEach: f => l.forEach(f) }; };
export const setDoc = async (d, v) => { const all = docs(); all[d.path] = { ...all[d.path], ...v }; ls.setItem('t_docs', JSON.stringify(all)); };
export const deleteDoc = async d => { const all = docs(); delete all[d.path]; ls.setItem('t_docs', JSON.stringify(all)); };
export const signOut = async () => window.__signInAs(null);
const later = async () => ({});
export const signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;

let browser;
const play = name => ({ id: 'id-' + name, name, courtId: 'football_full', objects: [], tokens: [], phases: [], currentPhase: 0, positions: 2, ts: 1700000000000 + name.length });
const list = (...names) => JSON.stringify(names.map(play));
const KNOWN = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1' };
const COURT = { courtdraw_free_court: 'football_full' };
const ANNA = 'courtdraw_tactics_anna', GUEST = 'courtdraw_tactics_guest';

async function open(storage) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  await ctx.route(u => u.origin !== BASE, r => /firebasejs/.test(r.request().url())
    ? r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  await ctx.route(u => u.pathname.startsWith('/.netlify/'), r => r.fulfill({ contentType: 'application/json', body: '{}' }));
  const seed = await ctx.newPage();
  await seed.goto(BASE + '/robots.txt');
  await seed.evaluate(s => { for (const k in s) localStorage.setItem(k, s[k]); }, { ...KNOWN, ...storage });
  await seed.close();
  return { ctx, page: await tab(ctx) };
}
async function tab(ctx) {
  const page = await ctx.newPage();
  page.on('dialog', d => d.accept());
  await page.goto(BASE + '/app');
  await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome && window.__signInAs);
  await page.waitForTimeout(300);
  return page;
}
const save = async (page, name) => { await page.evaluate(n => { document.getElementById('tactic-name-input').value = n; saveTactic(); }, name); await page.waitForTimeout(60); };
const answered = async page => { await page.evaluate(() => window.__answer()); await page.waitForTimeout(250); };
const shown = page => page.evaluate(() => state.savedTactics.map(t => t.name));
const kept = (page, key = ANNA) => page.evaluate(k => (JSON.parse(localStorage.getItem(k)) || []).map(t => t.name).sort(), key);
const paywall = page => page.evaluate(() => document.getElementById('modal-paywall').classList.contains('open'));
const SIGNED_IN = { t_user: 'anna', t_plan: 'pro', courtdraw_fs_migrated_anna: '1', [ANNA]: list('a', 'bb', 'ccc', 'dddd') };

test('the plan is slow: the plays are there at once, and a save adds to them', async () => {
  const { ctx, page } = await open({ ...SIGNED_IN, ...COURT, t_answer: 'late', courtdraw_sessions_anna: '[{"name":"Monday","plays":[]}]' });
  same(await shown(page), ['a', 'bb', 'ccc', 'dddd'], 'in the library before the plan');
  same(await page.evaluate(() => state.savedSessions.map(s => s.name)), ['Monday'], 'training sessions');
  await save(page, 'new');
  same(await paywall(page), false, 'asked to pay before the plan is known');
  same(await kept(page), ['a', 'bb', 'ccc', 'dddd', 'new'], 'kept');
  await answered(page);
  same(await shown(page), ['a', 'bb', 'ccc', 'dddd', 'new'], 'in the library after the plan');
  same(await kept(page), ['a', 'bb', 'ccc', 'dddd', 'new'], 'kept after the plan');
  await ctx.close();
});

test('the plan cannot be read: every save adds to the plays', async () => {
  const { ctx, page } = await open({ ...SIGNED_IN, ...COURT, t_answer: 'never' });
  await save(page, 'new');
  await save(page, 'newer');
  same(await kept(page), ['a', 'bb', 'ccc', 'dddd', 'new', 'newer'], 'kept');
  same(await shown(page), ['a', 'bb', 'ccc', 'dddd', 'new', 'newer'], 'in the library');
  await ctx.close();
});

test('the first line somebody draws leaves the saved plays alone', async () => {
  const { ctx, page } = await open({ ...SIGNED_IN, t_plan: 'free', t_answer: 'late' });
  await page.evaluate(() => claimFreeCourt());
  same(await kept(page), ['a', 'bb', 'ccc', 'dddd'], 'kept');
  await ctx.close();
});

test('signing in with the save window open: the plays of before, of the account and the new one, each once', async () => {
  const { ctx, page } = await open({ ...COURT, [GUEST]: list('guest'), [ANNA]: list('a', 'bb', 'ccc', 'dddd'), t_plan: 'pro', courtdraw_fs_migrated_anna: '1', t_answer: 'late' });
  same(await shown(page), ['guest'], 'before signing in');
  await page.evaluate(() => { openModal('modal-save-quick'); document.getElementById('tactic-name-quick').value = 'new'; window.__signInAs('anna'); quickSaveTactic(); });
  const all = ['a', 'bb', 'ccc', 'dddd', 'guest', 'new'];
  same(await kept(page), all, 'kept');
  same(await kept(page, GUEST), [], 'left for the next guest');
  await answered(page);
  same((await shown(page)).sort(), all, 'in the library after the plan');
  same(await kept(page), all, 'kept after the plan');
  await ctx.close();
});

test('the limit of a free account still counts once the plan is known', async () => {
  const { ctx, page } = await open({ ...COURT, t_user: 'anna', courtdraw_fs_migrated_anna: '1', [ANNA]: list('a', 'bb', 'ccc') });
  await save(page, 'new');
  same([await paywall(page), await kept(page)], [true, ['a', 'bb', 'ccc']], 'a fourth save');
  await ctx.close();
});

test('two tabs: both saves are kept, and a deleted play stays deleted', async () => {
  for (const [who, key] of [[SIGNED_IN, ANNA], [{ [GUEST]: list('a') }, GUEST]]) {
    const { ctx, page } = await open({ ...who, ...COURT });
    const other = await tab(ctx);
    const before = await kept(page, key);
    await save(page, 'one');
    await save(other, 'two');
    same(await kept(page, key), [...before, 'one', 'two'].sort(), 'kept');
    await other.evaluate(() => deleteTactic(state.savedTactics.findIndex(t => t.name === 'a')));
    // The other tab is another process in WebKit and sees a change a moment later. A play that came back stays, and fails here.
    await page.waitForFunction(k => !JSON.parse(localStorage.getItem(k)).some(t => t.name === 'a'), key, { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(100);
    same(await kept(page, key), [...before, 'one', 'two'].filter(n => n !== 'a').sort(), 'after deleting one');
    if (key === ANNA) await save(other, 'three');
    same((await shown(other)).includes('a'), false, 'the deleted play came back');
    await ctx.close();
  }
});

test('an answer that comes after another account signed in goes to nobody else', async () => {
  const docs = JSON.stringify({ 'userPlays/anna/plays/id-cloud': { id: 'id-cloud', ts: 1, data: JSON.stringify(play('cloud')) } });
  const { ctx, page } = await open({ ...SIGNED_IN, ...COURT, t_docs: docs });
  same((await kept(page)).includes('cloud'), true, 'the play from the account');
  await page.evaluate(() => { localStorage.setItem('t_answer', 'late'); window.__syncPlaysFromFirestore('anna'); window.__signInAs('ben'); });
  await answered(page);
  same([await shown(page), await kept(page, 'courtdraw_tactics_ben')], [[], []], "ben's plays");
  await page.evaluate(() => window.__signInAs(null));
  await save(page, 'guest');
  same([await kept(page, GUEST), await kept(page)], [['guest'], ['a', 'bb', 'ccc', 'cloud', 'dddd']], 'signed out');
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
      try { await tried(t, engine, browser); passed++; console.log(`  ✓ [${engine}] ${t.name}`); }
      catch (e) { failed++; console.log(`  ✗ [${engine}] ${t.name}\n      ${e.message}`); }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
