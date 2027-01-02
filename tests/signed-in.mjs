// What a page shows to somebody who is signed in, to somebody who is not, and
// before that is known: the menu of the homepage, the sign-in page, the club page.
//
// The real Firebase SDK, so that what it keeps in the browser is the real thing.
// Google's servers and our own are stand-ins; `slow` holds back who it is.
//
// Needs, besides Playwright:  npm install --no-save firebase@10.12.2
// Run: node tests/signed-in.mjs [part of a test name]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

const require = createRequire(import.meta.url), pw = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SDK = path.dirname(require.resolve('firebase/package.json'));
const tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (a, b, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain' };
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; if (p === '/app') p = '/courtdraw-app.html'; const f = path.join(ROOT, path.normalize(p));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1');
await new Promise(r => srv.on('listening', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const part = o => Buffer.from(JSON.stringify(o)).toString('base64url'), TOKEN = `${part({ alg: 'RS256' })}.${part({ sub: 'u1', exp: 4e9, iat: 1 })}.x`;
const KEY = `firebase:authUser:${fs.readFileSync(path.join(ROOT, 'src/firebase.js'), 'utf8').match(/apiKey:\s+"([^"]+)/)[1]}:[DEFAULT]`;
const ACCOUNT = { uid: 'u1', email: 'coach@example.com', emailVerified: true, isAnonymous: false, providerData: [], stsTokenManager: { refreshToken: 'r', accessToken: TOKEN, expirationTime: 4e12 }, createdAt: '1', lastLoginAt: '1', apiKey: KEY.split(':')[2], appName: '[DEFAULT]' };
const FIRESTORE = `export const getFirestore = () => ({}), collection = () => ({}), arrayUnion = () => ({}), onSnapshot = () => () => {}; export const doc = () => ({});
export const getDoc = async () => { const d = await (await fetch('/test-record')).json(); return { exists: () => true, data: () => d }; };
export const getDocs = async () => ({ forEach() {}, docs: [], empty: true }), setDoc = async () => {}, deleteDoc = async () => {};`;
const CLUB = { clubId: 'club_u1', clubName: 'Riverside', clubCode: 'ABC123', logoUrl: null, teamColorA: '#112244', teamColorB: '#aa1122' };
const TACTICS = [{ name: 'Overlap', courtId: 'football_full', authorName: 'b@example.com', _firestoreId: 't1' }], MEMBERS = [{ uid: 'b', email: 'b@example.com' }];
const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }, COMPUTER = { viewport: { width: 1280, height: 800 } };

let browser;
// session: kept as the sign-in form leaves it ('form'), as Firebase keeps it from the next page on ('kept'), or none.
async function visitor(size, { session = 'kept', record = { plan: 'pro', username: 'c' }, storage = {} } = {}) {
  const ctx = await browser.newContext({ ...size, serviceWorkers: 'block' });
  const v = { ctx, slow: 0, ended: false, firebase: true, record, recordSlow: 0, functions: {}, asked: [] };
  const answer = (r, o, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(o) }).catch(() => {});
  await ctx.route(u => u.origin !== BASE, async r => { const u = new URL(r.request().url());
    if (u.host === 'www.gstatic.com' && v.firebase) { const f = path.basename(u.pathname); return r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: f === 'firebase-firestore.js' ? FIRESTORE : fs.readFileSync(path.join(SDK, f), 'utf8') }); }
    if (u.host === 'identitytoolkit.googleapis.com') { if (r.request().method() === 'OPTIONS') return answer(r, {}); await wait(v.slow); return v.ended ? answer(r, { error: { code: 400, message: 'USER_NOT_FOUND' } }, 400) : answer(r, { users: [{ localId: 'u1', email: 'coach@example.com', createdAt: '1', lastLoginAt: '1' }] }); }
    return r.abort(); });
  await ctx.route(BASE + '/test-record', async r => { await wait(v.recordSlow); answer(r, v.record); });
  await ctx.route(/\/(api|\.netlify\/functions)\/([\w-]+)/, async r => { const name = r.request().url().match(/(?:api|functions)\/([\w-]+)/)[1]; v.asked.push(name); const f = v.functions[name]; f ? answer(r, ...await f()) : answer(r, {}); });
  await ctx.addInitScript(() => { window.saw = []; const look = () => { const f = document.getElementById('form-signin'); if (f) for (const id of ['form-signin', 'form-signup']) { const e = document.getElementById(id); if (e?.checkVisibility({ visibilityProperty: true }) && !saw.includes(id)) saw.push(id); } requestAnimationFrame(look); }; requestAnimationFrame(look); });
  const page = v.page = await ctx.newPage(); page.setDefaultTimeout(8000); v.errors = []; page.on('pageerror', e => v.errors.push(e.message));
  await page.goto(BASE + '/robots.txt'); await page.evaluate(([s, k, a]) => { for (const n in s) localStorage.setItem(n, s[n]); if (a) localStorage.setItem(k, JSON.stringify(a)); },
    [{ courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', ...storage }, KEY, session && ACCOUNT]);
  if (session === 'kept') { await page.goto(BASE + '/login.html?next=/robots.txt'); await page.waitForURL(u => u.pathname === '/robots.txt'); assert(!await page.evaluate(k => localStorage.getItem(k), KEY), 'Firebase did not move the session'); }
  v.go = at => page.goto(BASE + at, { waitUntil: 'commit' }); return v;
}
const menu = page => page.evaluate(() => { const m = document.getElementById('nav-mobile-menu'); if (!m.classList.contains('open')) toggleMobileNav();
  return [...m.querySelectorAll('.mob-cta a, .mob-cta button')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => e.textContent.trim()); });
const top = page => page.evaluate(() => [document.querySelector('#nav-cta-guest a'), document.getElementById('nav-avatar')].map(e => e.checkVisibility({ visibilityProperty: true })));

// The first use of its storage can take a browser longer than the page itself, so
// that is done before: what counts here is that the page waits for nothing else.
const wakeStorage = page => page.evaluate(() => new Promise(done => { const from = performance.now(), ask = indexedDB.open('awake'); ask.onsuccess = ask.onerror = () => { ask.result?.close(); done(Math.round(performance.now() - from)); }; }));

// ── The homepage ─────────────────────────────────────────────────────────────
test('homepage, signed out: "Sign in" is there at once, without waiting for Firebase', async () => {
  for (const size of [PHONE, COMPUTER]) { const v = await visitor(size, { session: null }); v.firebase = false; const woke = await wakeStorage(v.page); await v.go('/'); await v.page.waitForSelector('#start-drawing-section', { state: 'attached' });
    const kept = await v.page.evaluate(async () => ({ uid: await keptSession, at: Math.round(performance.now()) })), note = `storage woke in ${woke} ms, the page: ${JSON.stringify(kept)}:`; same(kept.uid, null, note);
    // The button fades, so it shows with the next frame the browser draws. Nothing else may hold it: the way out after 5 seconds is not good enough.
    if (size === COMPUTER) await v.page.waitForFunction(() => document.querySelector('#nav-cta-guest a').checkVisibility({ visibilityProperty: true }), null, { polling: 50, timeout: 4000 }).catch(() => {});
    if (size === PHONE) same(await menu(v.page), ['Sign in'], note); else same(await top(v.page), [true, false], note); await v.ctx.close(); }
});
test('homepage, signed in: neither while it is not known, then the board and "Sign out"', async () => {
  for (const session of ['form', 'kept']) { const v = await visitor(PHONE, { session }); v.slow = 1500; v.recordSlow = 800; await v.go('/'); await v.page.waitForFunction(() => window.toggleNavDropdown);
    same(await menu(v.page), [], `${session}, not known yet:`); assert(!(await top(v.page))[1], 'the initials came too early');
    await v.page.waitForFunction(() => document.getElementById('nav-user-wrap')?.style.display === 'flex'); same(await menu(v.page), ['Open the board', 'Sign out'], `${session}, known, the plan not yet:`);
    same(await v.page.locator('#nav-avatar').textContent(), 'CO'); assert(!await v.page.locator('#nav-plan-pill').isVisible(), 'a plan before it is known');
    await v.page.waitForFunction(() => document.getElementById('nav-plan-pill')?.textContent === 'Pro'); assert(await v.page.locator('#nav-plan-pill').isVisible(), 'the plan');
    same(await v.page.locator('.mob-cta a:visible').getAttribute('href'), '/app'); await v.page.tap('.mob-cta button'); await v.page.waitForLoadState('load'); await v.page.waitForFunction(() => !document.getElementById('nav-mobile-menu')?.classList.contains('open')); await wait(500);
    same(await menu(v.page), ['Sign in'], 'signed out:'); same(v.errors, []); await v.ctx.close(); }
});
test('homepage on a computer: no "Sign in" for somebody who is signed in, at no moment', async () => {
  const v = await visitor(COMPUTER); v.slow = 800; await v.go('/'); await v.page.waitForFunction(() => window.toggleNavDropdown); same(await top(v.page), [false, false], 'not known yet:');
  await v.page.waitForFunction(() => document.getElementById('nav-user-wrap')?.style.display === 'flex'); same(await top(v.page), [false, true], 'known:'); await v.ctx.close();
});
test('homepage, the session has ended: "Sign in" comes back', async () => {
  const v = await visitor(PHONE); v.ended = true; await v.go('/'); await v.page.waitForFunction(() => window.toggleNavDropdown); await wait(700); same(await menu(v.page), ['Sign in']); await v.ctx.close();
});

// ── The sign-in page ─────────────────────────────────────────────────────────
test('sign-in page, signed in: it goes on by itself and never shows the form', async () => {
  for (const [at, plan, to] of [['/login.html', 'club', '/club-admin.html'], ['/login.html?mode=signup', 'pro', '/'], ['/login.html?next=/withdraw.html', 'free', '/withdraw.html'], ['/login.html?checkout=proYearly', 'free', '/courtdraw-app.html']]) {
    const v = await visitor(PHONE, { record: { plan, username: 'c' } }); v.slow = 700; await v.go(at); await v.page.waitForFunction(() => window.handleReset); await wait(200);
    same(await v.page.evaluate(() => saw), [], at); assert(await v.page.getByText('You are signed in').isVisible(), `${at}: nothing says why`);
    await v.page.waitForURL(u => u.pathname === to); if (at.includes('checkout')) same(await v.page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout')), 'proYearly', at);
    await v.page.goBack(); await wait(300); assert(!v.page.url().includes('login'), `${at}: "back" leads to the form again`); await v.ctx.close(); }
});
test('sign-in page, signed out: the form is there at once, and nothing is left in the browser', async () => {
  const v = await visitor(PHONE, { session: null }); v.firebase = false; await v.go('/login.html'); await v.page.waitForSelector('#form-signin', { timeout: 1500 }); assert(!await v.page.getByText('You are signed in').isVisible(), 'the wrong message');
  assert(!(await v.page.evaluate(async () => (await indexedDB.databases()).map(d => d.name))).includes('firebaseLocalStorageDb'), 'an empty database stayed behind'); await v.ctx.close();
});
test('sign-in page: the form comes when the session has ended, or Firebase cannot be reached', async () => {
  let v = await visitor(PHONE); v.ended = true; await v.go('/login.html'); await v.page.waitForSelector('#form-signin', { timeout: 3000 }); assert(!await v.page.getByText('You are signed in').isVisible(), 'the message stayed'); await v.ctx.close();
  v = await visitor(PHONE); v.firebase = false; await v.page.clock.install(); await v.go('/login.html'); await v.page.getByText('You are signed in').waitFor(); await v.page.clock.fastForward(11000); await v.page.waitForSelector('#form-signin', { timeout: 2000 }); await v.ctx.close();
});
test('sign-in page: a plan that does not arrive holds nobody up', async () => {
  const v = await visitor(PHONE); v.recordSlow = 60000; await v.go('/login.html'); await v.page.waitForURL(u => u.pathname === '/', { timeout: 6500 }); await v.ctx.close();
});

// ── The club page ────────────────────────────────────────────────────────────
const LOOK = o => ({ courtdraw_club_look: JSON.stringify({ uid: 'u1', clubName: 'Riverside', logoUrl: null, teamColorA: '#112244', teamColorB: '#aa1122', owner: true, ...o }) });
const seen = page => page.evaluate(() => { const c = document.getElementById('admin-content'), t = id => document.getElementById(id).textContent; return { open: c.checkVisibility(), usable: c.checkVisibility() && !c.inert, title: t('page-title'), coaches: t('stat-coaches'), tactics: t('stat-tactics'), code: t('stat-code') }; });
function club(v) { const gate = {}; for (const [name, a] of [['get-club-data', CLUB], ['get-club-members', { members: MEMBERS }], ['get-club-tactics', { tactics: TACTICS }]]) { let open; const p = new Promise(r => { open = r; }); gate[name] = (...x) => open(x.length ? x : [a]); v.functions[name] = () => p; } return gate; }

test('club page: everything is asked for side by side, the plays once, and each number shows as it comes', async () => {
  const v = await visitor(PHONE, { record: { plan: 'club' } }), let_ = club(v); await v.go('/club-admin.html'); await wait(1500);
  same([...v.asked].sort(), ['get-club-data', 'get-club-members', 'get-club-tactics']); assert(!(await seen(v.page)).open, 'open before the server said whose club it is');
  let_['get-club-data'](); await v.page.waitForFunction(() => /ABC123/.test(document.getElementById('stat-code')?.textContent)); same(await seen(v.page), { open: true, usable: true, title: 'Riverside — Admin', coaches: '—', tactics: '—', code: 'ABC123' });
  let_['get-club-members'](); await v.page.waitForFunction(() => document.getElementById('stat-coaches')?.textContent === '1 / 10'); assert(await v.page.locator('.coach-email').evaluate(e => e.textContent === 'b@example.com' && e.clientWidth >= 150 && e.scrollWidth <= e.clientWidth), 'the email of the coach cannot be read'); same((await seen(v.page)).tactics, '—');
  let_['get-club-tactics'](); await v.page.waitForFunction(() => document.getElementById('stat-tactics')?.textContent === '1'); assert(await v.page.locator('#roster-list').getByText('1 play', { exact: true }).isVisible(), 'the plays of the coach');
  same(v.asked.length, 3); same(v.errors, []); await v.ctx.close();
});
test('club page: the name stands at once on the next visit, and nothing can be pressed before the answer', async () => {
  const v = await visitor(PHONE, { record: { plan: 'club' } }); let let_ = club(v); for (const k in let_) let_[k](); await v.go('/club-admin.html');
  await v.page.waitForFunction(() => ['stat-coaches', 'stat-tactics', 'stat-code'].every(id => !/—/.test(document.getElementById(id)?.textContent ?? '—')));   // only what has come can be kept
  let_ = club(v); v.slow = 1500; await v.go('/club-admin.html'); await v.page.waitForFunction(() => document.getElementById('admin-content')?.checkVisibility(), null, { timeout: 1200 }); same(await seen(v.page), { open: true, usable: false, title: 'Riverside — Admin', coaches: '1 / 10', tactics: '1', code: 'ABC123' }, 'with its three numbers:');
  let_['get-club-data']({ ...CLUB, clubName: 'Harbor' }); await v.page.waitForFunction(() => !document.getElementById('admin-content').inert); same((await seen(v.page)).title, 'Harbor — Admin'); same(await v.page.inputValue('#club-name-field'), 'Harbor'); await v.ctx.close();
});
const LOGO = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22/%3E', STANDARD = ['#60a5fa', '#dc2626'];
const logo = page => page.evaluate(() => { const e = id => document.getElementById(id); return { shown: e('logo-preview').checkVisibility(), address: e('club-logo-url').value, button: e('btn-remove-logo').checkVisibility(), colors: [e('color-team-a').value, e('color-team-b').value] }; });
const answered = page => page.waitForFunction(() => /ABC123/.test(document.getElementById('stat-code')?.textContent));
test('club page: the three numbers are kept for this account only, follow what changes, and outlive a visit to the board', async () => {
  const v = await visitor(PHONE, { record: { plan: 'club', clubId: 'club_u1' }, storage: LOOK({ uid: 'u2', numbers: { 'stat-coaches': '9 / 10', 'stat-tactics': '77', 'stat-code': 'OLD999' } }) }); let let_ = club(v);
  const kept = () => v.page.evaluate(() => { const l = JSON.parse(localStorage.getItem('courtdraw_club_look')); return [l.uid, l.numbers]; }), all = page => page.waitForFunction(() => ['stat-coaches', 'stat-tactics', 'stat-code'].every(id => !/—/.test(document.getElementById(id)?.textContent ?? '—')));
  let_['get-club-members'](); await v.go('/club-admin.html'); await v.page.waitForFunction(() => /1 .+10/.test(document.getElementById('stat-coaches')?.textContent)); same((await kept())[0], 'u2', 'kept before the server said whose club it is:'); same((await seen(v.page)).tactics, '—', 'the number of another account:');
  let_['get-club-data'](); await answered(v.page); same(await kept(), ['u1', { 'stat-coaches': '1 / 10', 'stat-code': 'ABC123' }]); let_['get-club-tactics']({ tactics: TACTICS }); await all(v.page);
  v.page.on('dialog', d => d.accept()); v.functions['delete-club-tactic'] = async () => [{}]; await v.page.locator('#tactics-list .btn-danger').tap(); await v.page.waitForFunction(() => document.getElementById('stat-tactics').textContent === '0'); same((await kept())[1]['stat-tactics'], '0', 'after a play was deleted:');
  v.functions['get-club-look'] = async () => [{ clubName: 'Riverside', logoUrl: null, teamColorA: '#112244', teamColorB: '#aa1122' }]; await v.go('/courtdraw-app.html'); await v.page.waitForFunction(() => window.state === undefined ? document.getElementById('pro-badge')?.textContent.includes('CLUB') : true); for (let i = 0; i < 40 && !v.asked.includes('get-club-look'); i++) await wait(100);
  assert(v.asked.includes('get-club-look'), 'the board did not ask for the look'); await wait(400); same((await kept())[1]['stat-coaches'], '1 / 10', 'after the board:'); same(v.errors, []); await v.ctx.close();
});
test('club page: the address field takes an address, not the content of an uploaded picture', async () => {
  const v = await visitor(PHONE); const let_ = club(v); let_['get-club-data']({ ...CLUB, logoUrl: 'https://club.example/logo.png' }); await v.go('/club-admin.html'); await answered(v.page); same((await logo(v.page)).address, 'https://club.example/logo.png', 'an address stays:');
  v.functions['upload-club-logo'] = async () => [{ logoUrl: LOGO }]; await v.page.setInputFiles('#logo-file-input', { name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('x') }); await v.page.getByText('Logo uploaded').waitFor();
  const l = await logo(v.page); same([l.shown, l.address, l.button], [true, '', true], 'after the upload:'); await v.ctx.close();
});
test('sign-in page: the arrow of "Continue without account" stands on the line of the words', async () => {
  for (const width of [320, 360, 375, 382, 390, 430, 768, 951, 1280]) { const v = await visitor({ viewport: { width, height: 760 } }, { session: null }); await v.go('/login.html'); await v.page.waitForSelector('#form-signin');
    const [arrow, word] = await v.page.evaluate(() => { const t = [...document.querySelectorAll('main a strong')].find(e => /Continue without account/.test(e.textContent)).firstChild, at = i => { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 1); return r.getBoundingClientRect().top; }; return [at(t.data.indexOf('→')), at(t.data.indexOf('account') + 6)]; });
    assert(Math.abs(arrow - word) < 6, `${width} px: the arrow is ${arrow - word} px below`); await v.ctx.close(); }
});
test('club page: a logo and colors removed on another device go when the server answers', async () => {
  const v = await visitor(PHONE, { storage: LOOK({ logoUrl: LOGO }) }), let_ = club(v); await v.go('/club-admin.html'); await v.page.waitForFunction(() => document.getElementById('admin-content')?.checkVisibility());
  same(await logo(v.page), { shown: true, address: '', button: true, colors: ['#112244', '#aa1122'] }, 'kept:'); let_['get-club-data']({ ...CLUB, teamColorA: null, teamColorB: null }); await answered(v.page);
  same(await logo(v.page), { shown: false, address: '', button: false, colors: STANDARD }, 'after the answer:'); await v.ctx.close();
});
test('club page: a logo removed here is gone on the next visit too, and only if the server took it', async () => {
  const v = await visitor(PHONE); let let_ = club(v); for (const k in let_) k === 'get-club-data' ? let_[k]({ ...CLUB, logoUrl: LOGO }) : let_[k](); await v.go('/club-admin.html'); await answered(v.page);
  const kept = () => v.page.evaluate(() => JSON.parse(localStorage.getItem('courtdraw_club_look')).logoUrl), says = () => v.page.locator('#logo-status').textContent();
  v.functions['update-club-logo'] = async () => [{}, 500]; await v.page.tap('#btn-remove-logo'); await v.page.waitForFunction(() => document.getElementById('logo-status')?.textContent); assert(/Could not remove/.test(await says()), await says()); same([(await logo(v.page)).shown, await kept()], [true, LOGO], 'refused:');
  v.functions['update-club-logo'] = async () => [{ ok: true }]; await v.page.tap('#btn-remove-logo'); await v.page.getByText('Logo removed').waitFor(); same([(await logo(v.page)).shown, await kept()], [false, null], 'removed:');
  let_ = club(v); await v.go('/club-admin.html'); await v.page.waitForFunction(() => document.getElementById('admin-content')?.checkVisibility()); const next = await logo(v.page); same([next.shown, next.address, next.button], [false, '', false], 'the next visit, before the answer:'); await v.ctx.close();
});
test('club page: only the owner of the club gets that far', async () => {
  for (const look of [{ owner: undefined }, { uid: 'u2' }]) { const v = await visitor(PHONE, { storage: LOOK(look) }), let_ = club(v); await v.go('/club-admin.html'); await wait(1200); assert(!(await seen(v.page)).open, JSON.stringify(look)); let_['get-club-members']({}, 403); let_['get-club-tactics']({}, 403); let_['get-club-data']({}, 403); await v.page.getByText('Club plan required').waitFor(); await v.ctx.close(); }
  const v = await visitor(PHONE, { storage: LOOK({}) }), let_ = club(v); await v.go('/club-admin.html'); await wait(600); assert((await seen(v.page)).open, 'the kept name'); let_['get-club-data']({}, 403); await v.page.getByText('Club plan required').waitFor(); assert(!(await seen(v.page)).open, 'it stayed open'); assert(!await v.page.evaluate(() => localStorage.getItem('courtdraw_club_look')), 'it would open again next time'); await v.ctx.close();
});
test('club page on a phone: the buttons beside the fields stay in their box', async () => {
  const v = await visitor(PHONE, { storage: LOOK({}) }); club(v); await v.go('/club-admin.html'); await v.page.waitForFunction(() => document.getElementById('admin-content')?.checkVisibility());
  same(await v.page.evaluate(() => [...document.querySelectorAll('.field-row button')].filter(b => b.getBoundingClientRect().right > b.closest('.card').getBoundingClientRect().right - 8).map(b => b.textContent)), []); await v.ctx.close();
});
test('the line about the end of the trial names no charge to somebody who has cancelled, and does when it was taken back', async () => {
  const record = { plan: 'pro', username: 'c', isTrialing: true, trialEndsAt: new Date(Date.now() + 2 * 86400000 - 60000).toISOString(), trialAmount: 600, trialCurrency: 'EUR' };
  for (const [ends, says] of [[record.trialEndsAt, 'Your Pro trial ends in 2 days. You cancelled it, so nothing is charged.'], [null, 'Your Pro trial ends in 2 days, then €6 will be charged. Cancel before then and nothing is charged.']]) {
    const v = await visitor(PHONE, { record: { ...record, planEndsAt: ends } }); await v.go('/app?court=padel'); await v.page.locator('#trial-banner.show').waitFor(); const text = (await v.page.locator('#trial-banner-text').innerText()).replace(/€6\.00/, '€6'); assert(text === says, text); assert(!v.errors.length, v.errors.join()); await v.ctx.close(); }
});
test('the club page signs in to the same project as the other pages', async () => {
  const [a, b] = ['src/firebase.js', 'src/firebase-session.js'].map(f => Object.fromEntries([...fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/(apiKey|projectId|appId):\s+"([^"]+)"/g)].map(m => [m[1], m[2]]))); same(Object.keys(a).length, 3); same(a, b);
});

let passed = 0, failed = 0; const wanted = tests.filter(t => t.name.includes(process.argv[2] || ''));
for (const engine of ['chromium', 'webkit']) {
  try { browser = await pw[engine].launch(); }
  catch (e) { if (process.env.CI || engine === 'chromium') throw e; console.log(`  – WebKit is not installed here: its ${wanted.length} tests did NOT run`); continue; }
  const queue = [...wanted]; await Promise.all([1, 2, 3].map(async () => { for (let t; (t = queue.shift());) try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; } catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; } }));
  await browser.close();
}
srv.close(); console.log(`\n${passed}/${passed + failed} passed`); process.exit(failed ? 1 : 0);
