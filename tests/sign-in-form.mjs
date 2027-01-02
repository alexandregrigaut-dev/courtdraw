// The sign-in page before its script has loaded: the forms wait for it.
//
// Firebase comes from another server, so on a slow connection someone can fill
// in a form and press the button first. The page then has to stay where it is,
// do what was asked as soon as it can, and say so if it can't.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/sign-in-form.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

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
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('<title>other page</title>'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const FIREBASE = `
const none = () => ({}), later = async () => ({ exists: () => false, data: none, docs: [], forEach() {}, empty: true });
const user = (email) => ({ user: { uid: 'u1', email, getIdToken: async () => 't' } });
const enter = (how) => async (a, email, pw) => { await fetch('/api/stub?' + how); if (email.startsWith('wrong')) throw { code: 'auth/invalid-credential' }; return user(email); };
export const initializeApp = none, getFirestore = none, doc = none, collection = none, arrayUnion = none, serverTimestamp = none;
export const getAuth = () => ({ currentUser: null, authStateReady: async () => {} });
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(null), 0); return () => {}; };
export const getDoc = later, getDocs = later, setDoc = later, deleteDoc = later, updateDoc = later;
export const signOut = later, signInWithPopup = later, setPersistence = later, updateProfile = later, sendPasswordResetEmail = later;
export const signInWithEmailAndPassword = enter('signin'), createUserWithEmailAndPassword = enter('signup');
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;
let browser;
// `firebase` is when its files arrive: a time in ms, or 'never'.
async function open(firebase, query = '') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, serviceWorkers: 'block' });
  const seen = { addresses: [], calls: [] };
  await ctx.addInitScript((c) => localStorage.setItem('courtdraw_privacy_choice', c), JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }));
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', async r => {
    if (firebase === 'never') return;
    await new Promise(x => setTimeout(x, firebase));
    await r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
  });
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => { seen.calls.push(new URL(r.request().url()).search); return r.fulfill({ contentType: 'application/json', body: '{}' }); });
  const page = await ctx.newPage();
  page.on('request', r => { if (r.isNavigationRequest()) seen.addresses.push(r.method() + ' ' + r.url().replace(BASE, '')); });
  await page.goto(BASE + '/login.html' + query, { waitUntil: 'commit' });
  await page.waitForSelector('#signin-btn', { state: 'attached' });
  return { ctx, page, seen };
}
const signIn = async (page, email = 'coach@example.test') => { await page.fill('#signin-email', email); await page.fill('#signin-password', 'example-1'); await page.press('#signin-password', 'Enter'); };
const text = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e.offsetHeight ? e.textContent.trim() : ''; }, sel);

test('pressed before the script is there: the page stays, says so, and signs in once when it can', async () => {
  const { ctx, page, seen } = await open(2500);
  await signIn(page); await page.waitForTimeout(400);
  assert(seen.addresses.length === 1, `the page was left: ${seen.addresses.length} pages`);
  assert(await text(page, '#signin-btn') === 'Signing in…' && await page.isDisabled('#signin-btn'), `the button says "${await text(page, '#signin-btn')}"`);
  await page.waitForURL(u => !u.pathname.includes('login'), { timeout: 8000 });
  assert(seen.calls.filter(c => c === '?signin').length === 1, `signed in ${seen.calls.filter(c => c === '?signin').length} times`);
  assert(seen.addresses.length === 2 && !seen.addresses[1].includes('?'), `went to ${seen.addresses.slice(1)}`);
  await ctx.close();
});

test('and creating an account the same way', async () => {
  const { ctx, page, seen } = await open(2500);
  await page.click('#tab-signup');
  await page.fill('#signup-email', 'new@example.test'); await page.fill('#signup-password', 'example-1'); await page.check('#terms-accepted'); await page.press('#signup-password', 'Enter');
  await page.waitForTimeout(400);
  assert(seen.addresses.length === 1, `the page was left: ${seen.addresses.length} pages`);
  assert(await text(page, '#signup-btn') === 'Creating account…', `the button says "${await text(page, '#signup-btn')}"`);
  await page.waitForURL(u => !u.pathname.includes('login'), { timeout: 8000 });
  assert(seen.calls.filter(c => c === '?signup').length === 1, `created ${seen.calls.filter(c => c === '?signup').length} times`);
  await ctx.close();
});

test('when the script never comes, it says so and the button can be pressed again', async () => {
  const { ctx, page, seen } = await open('never');
  await page.evaluate(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => real(f, ms > 5000 ? ms / 20 : ms, ...a); });
  for (const time of ['first', 'second']) {
    await signIn(page); await page.waitForTimeout(1300);
    assert(/connection/.test(await text(page, '#error-msg')), `${time} time: says "${await text(page, '#error-msg')}"`);
    assert(await text(page, '#signin-btn') === 'Sign in' && !await page.isDisabled('#signin-btn'), `${time} time: the button says "${await text(page, '#signin-btn')}"`);
  }
  assert(seen.addresses.length === 1, `the page was left: ${seen.addresses.length} pages`);
  await ctx.close();
});

test('with the script there nothing changes: a wrong password is told, the right one signs in', async () => {
  const { ctx, page, seen } = await open(0);
  await page.waitForTimeout(700);
  await signIn(page, 'wrong@example.test'); await page.waitForTimeout(300);
  assert(await text(page, '#error-msg') === 'Incorrect email or password.', `says "${await text(page, '#error-msg')}"`);
  await signIn(page); await page.waitForURL(u => !u.pathname.includes('login'), { timeout: 8000 });
  assert(seen.addresses.length === 2, `${seen.addresses.length} pages`);
  await ctx.close();
});

test('no form of the site sends its fields along with the address', async () => {
  for (const f of ['login.html', 'courtdraw-app.html', 'join-club.html', 'club-admin.html', 'profile.html', 'withdraw.html', 'index.html', 'community.html']) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const [form] of html.matchAll(/<form\b[^>]*>/g)) assert(/method="post"/.test(form), `${f}: ${form}`);
  }
});

// The live page is not the file: every link there has its attributes in single
// quotes, with a backslash before the ones inside, which is no JavaScript any more.
const asServed = html => html.replace(/<a\s[^>]*>/g, tag => tag.replace(/=\s*"([^"]*)"/g, (m, v) => `='${v.replace(/'/g, "\\'")}'`));
for (const [name, link] of [['at the top', 'main .card > a:first-of-type'], ['below the form', '.btn-guest']]) for (const firebase of [0, 'never']) test(`"Continue without account" ${name} forgets the plan that was kept, ${firebase ? 'also without Firebase' : 'with Firebase'}`, async () => {
  const { ctx, page } = await open(firebase); const wrong = []; page.on('pageerror', e => wrong.push(e.message));
  await ctx.route('**/login.html*', async r => { const got = await r.fetch(); await r.fulfill({ response: got, body: asServed(await got.text()) }); }); await page.goto(BASE + '/login.html', { waitUntil: 'commit' }); await page.waitForSelector('.btn-guest'); assert((await page.content()).includes('btn-guest'), 'the page');
  await ctx.route('**/courtdraw-app.html*', r => r.fulfill({ contentType: 'text/html', body: 'the app' }));
  await page.evaluate(() => { localStorage.setItem('courtdraw_pending_checkout', 'proMonthly'); localStorage.setItem('courtdraw_pending_checkout_at', String(Date.now())); localStorage.setItem('courtdraw_pending_checkout_source', 'x'); });
  const a = page.locator(link); assert(/Continue without account/.test(await a.textContent()), 'the link'); await a.hover(); await a.click(); await page.waitForURL('**/courtdraw-app*');
  const kept = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('courtdraw_pending_checkout'))); assert(!kept.length, `still kept: ${kept}`); assert(!wrong.length, wrong.join()); await ctx.close();
});
test('no link of this page has a handler that the live page would break', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'login.html'), 'utf8'), bad = (html.match(/<a\s[^>]*>/g) || []).filter(t => /\son\w+="[^"]*'/.test(t)); assert(!bad.length, bad.map(t => t.slice(0, 60)).join());
  const { ctx, page } = await open('never'); for (const sel of ['main .card > a:first-of-type', '.club-code']) { const look = () => page.locator(sel).evaluate(e => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderColor, c.color].join(); }), before = await look(); await page.hover(sel); await page.waitForTimeout(300); assert(await look() !== before, `${sel} does not answer to the pointer`); } await ctx.close();
});

// Who chose a plan comes here to buy it: no way around the account, Google first, as in the app.
test('with a chosen plan: Google above the form, all of it on the first screen of a phone, and no way without an account', async () => {
  const login = fs.readFileSync(path.join(ROOT, 'login.html'), 'utf8'), plans = [...login.match(/const PLANS = new Map\(([\s\S]*?)\);/)[1].matchAll(/\['(\w+)',/g)].map(m => m[1]); assert(plans.length === 4, plans.join());
  for (const plan of plans) for (const [width, height] of [[390, 664], [360, 640], [820, 1180]]) {
    const { ctx, page } = await open(0, `?checkout=${plan}`); await page.setViewportSize({ width, height }); await page.waitForFunction(() => /Google/.test(document.getElementById('google-btn').textContent) && /trial/.test(document.querySelector('h1').textContent));
    for (const tab of ['signup', 'signin']) { await page.click(`#tab-${tab}`); const at = await page.evaluate(t => ['google-btn', `${t}-email`, `${t}-password`, `${t}-btn`].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.height > 40 ? [r.top, r.bottom] : [NaN, NaN]; }).flat(), tab);
      assert(at.every((y, i) => y > (at[i - 1] ?? 0) && y <= height), `${plan}, ${width}, ${tab}: ${at.map(Math.round)}`); assert(!await page.locator('text=Continue without account').first().isVisible() && !await page.locator('.btn-guest').isVisible(), 'the way without an account'); assert(await page.locator('.divider:visible').count() === 1, 'one line with "or"'); }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'too wide'); await ctx.close();
  }
  for (const query of ['', '?mode=signup', '?checkout=other']) { const { ctx, page } = await open(0, query); await page.waitForTimeout(300); const [form, google] = await page.evaluate(() => ['form-signin', 'google-btn'].map(id => [...document.querySelectorAll('.card *')].indexOf(document.getElementById(id)))); assert(google > form && await page.locator('.just-draw').isVisible() && await page.locator('.btn-guest').isVisible(), `${query}: the page as it was`); await ctx.close(); }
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
      try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
