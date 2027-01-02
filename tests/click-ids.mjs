// A visitor from an advertisement: the reference in the address (fbclid, gclid,
// utm_source and so on) goes on to our own pages with the click, so that the
// board still has it when somebody accepts cookies there. Nothing is stored,
// and no shared play carries it.
//
// Run: node tests/click-ids.mjs [part of a test name]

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
const same = (got, want, msg) => assert(JSON.stringify(got) === JSON.stringify(want), `${msg}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const AD = 'utm_source=facebook&utm_medium=paid_social&utm_campaign=jan27_uk_pe&utm_content=video1_uk&fbclid=TEST123';
const PAGES = ['/basketball-tactics-board/', '/football-tactics-board/', '/pe-teachers/', '/'];

// What the two see: the address at the moment they load and at every report.
const GTAG = `(() => { const run = a => window.__seen.push(['ga', a[0] === 'event' ? a[1] : a[0], (a[0] === 'config' && a[2] && a[2].page_location) || location.href]);
  const q = window.dataLayer; q.forEach(run); const push = q.push.bind(q); q.push = (...x) => { x.forEach(run); return push(...x); }; })()`;
const FBQ = `(() => { window.__seen.push(['meta', 'loaded', location.href]); const run = a => window.__seen.push(['meta', a[1], location.href]);
  fbq.callMethod = (...a) => run(a); fbq.queue.forEach(a => run([...a])); fbq.queue.length = 0; })()`;
const AUTH = `
const user = () => { const u = localStorage.getItem('test_uid'); return u && { uid: u, email: 'coach@example.com', providerData: [], getIdToken: async () => 'tok' }; };
const cbs = [], signIn = async () => { localStorage.setItem('test_uid', 'u1'); cbs.forEach(f => f(user())); return { user: user(), isNew: false }; };
export const getAuth = () => ({ get currentUser() { return user(); }, authStateReady: async () => {} });
export const onAuthStateChanged = (a, f) => { cbs.push(f); setTimeout(() => f(user()), 0); return () => {}; };
export const createUserWithEmailAndPassword = signIn, signInWithEmailAndPassword = signIn, signInWithPopup = signIn;
export const getAdditionalUserInfo = () => ({ isNewUser: false }), signOut = async () => {}, setPersistence = async () => {}, sendPasswordResetEmail = async () => {}, updateProfile = async () => {};
export const browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }`;
const STORE = `
export const getFirestore = () => ({}), collection = () => ({}), onSnapshot = () => () => {}, arrayUnion = () => ({}), doc = () => ({});
export const getDoc = async () => ({ exists: () => false, data: () => ({}) }), getDocs = async () => ({ forEach() {}, docs: [], empty: true });
export const setDoc = async () => {}, deleteDoc = async () => {};`;

async function visit(b, address, { storage = {}, block } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }), asked = [], errors = [];
  const js = (r, body) => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body });
  await ctx.route(u => u.origin !== BASE, r => {
    const u = r.request().url();
    if (/gstatic\.com\/firebasejs/.test(u)) return js(r, u.includes('auth') ? AUTH : u.includes('firestore') ? STORE : 'export const initializeApp = () => ({});');
    if (/googletagmanager|google-analytics|facebook/.test(u)) asked.push(u);
    return u.includes('googletagmanager.com/gtag/js') ? js(r, GTAG) : u.includes('fbevents.js') ? js(r, FBQ) : r.abort();
  });
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"tactics":[],"members":[],"total":0}' }));
  if (block) await ctx.route(block, r => r.abort());
  await ctx.addInitScript(s => {
    window.__seen = []; window.__copied = [];
    for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]);
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { if (window.__noClipboard) throw new Error('no'); window.__copied.push(t); } } }); } catch { /* the test says so */ }
  }, { cd_welcomed: '1', pwa_banner_dismissed: '1', ...storage });
  const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + address); await page.waitForTimeout(150);
  return { ctx, page, asked, errors };
}
const boardReady = page => page.waitForFunction(() => location.pathname === '/app' && document.querySelector('.player-token') && document.readyState === 'complete');
const given = address => [...new URL(address).searchParams].filter(([k]) => /^(utm_|fbclid|gclid|gbraid|wbraid)/.test(k)).map(p => p.join('=')).join('&');
// The page of the sign-in finds an account and goes on at once, so there is no
// finished reload to wait for.
const signedIn = page => page.evaluate(() => { localStorage.setItem('test_uid', 'u1'); setTimeout(() => location.reload(), 0); });
// The first link in sight that leads to the board: with a court, or to a play.
const toBoard = (page, how) => page.locator(`a[href^="/app?${how}"]:visible`).first();
// Where a link leads at the moment of a click, without going there.
const goesTo = (page, options) => page.evaluate(([sel, type, button]) => {
  const a = document.querySelector(sel), was = a.getAttribute('href'); let at = null;
  addEventListener(type, e => { at = a.href; e.preventDefault(); }, { once: true });
  a.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button }));
  return new Promise(r => setTimeout(() => r({ at, left: a.getAttribute('href') === was }), 20));
}, options);

for (const start of PAGES) test(`${start}: from an ad to the board, accepted there, both see where the visitor came from`, async b => {
  const { ctx, page, asked, errors } = await visit(b, `${start}?${AD}`);
  const link = toBoard(page, 'court'), was = new URL(await link.getAttribute('href'), BASE);
  await link.click(); await boardReady(page);
  const now = new URL(page.url());
  same(given(now.href), AD, 'the address of the board');
  for (const [k, v] of was.searchParams) same(now.searchParams.get(k), v, k);
  same(asked, [], 'before the answer');
  await page.click('#pc-yes'); await page.waitForFunction(() => window.__seen.some(s => s[1] === 'PageView') && window.__seen.some(s => s[1] === 'config'));
  await page.evaluate(() => reportToMeta('FirstDraw')); await page.waitForTimeout(100);
  const seen = await page.evaluate(() => window.__seen);
  same(['PageView', 'FirstDraw', 'loaded', 'config'].filter(n => !seen.some(s => s[1] === n)), [], 'not reported');
  same(seen.filter(s => given(s[2]) !== AD), [], 'reports without it');
  assert(!errors.length, errors.join()); await ctx.close();
});

for (const start of PAGES) test(`${start}: from an ad to the board, refused, nothing is loaded and nothing kept`, async b => {
  const { ctx, page, asked } = await visit(b, `${start}?${AD}`);
  await toBoard(page, 'court').click(); await boardReady(page);
  same(given(page.url()), AD, 'the address of the board'); await page.click('#pc-no'); await page.waitForTimeout(300);
  same(asked, [], 'asked');
  await page.reload(); await boardReady(page); await page.waitForTimeout(300); same(asked, [], 'asked after a reload');
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  assert(!/TEST123|jan27|video1/.test(kept), kept); await ctx.close();
});

test('somebody who has refused: the reference is not passed on', async b => {
  const { ctx, page } = await visit(b, `/pe-teachers/?${AD}`);
  await page.click('#pc-no'); await toBoard(page, 'court').click(); await boardReady(page);
  same(given(page.url()), '', 'the address of the board'); await ctx.close();
});

test('a play from an ad page, accepted only after it has opened', async b => {
  const { ctx, page } = await visit(b, `/basketball-tactics-board/?${AD}&gclid=G-1.x`);
  await toBoard(page, 'play').click(); await boardReady(page); await page.waitForFunction(() => !new URLSearchParams(location.search).has('play'));
  await page.click('#pc-yes'); await page.waitForFunction(() => window.__seen.some(s => s[1] === 'PageView') && window.__seen.some(s => s[1] === 'config'));
  same((await page.evaluate(() => window.__seen)).filter(s => given(s[2]) !== `${AD}&gclid=G-1.x`), [], 'reports without it'); await ctx.close();
});

test('no reference in the address: every link stays as it is, in the page and at the click', async b => {
  for (const start of PAGES) {
    const { ctx, page } = await visit(b, `${start}?ref=x&play=1`);
    const bad = await page.evaluate(async () => {
      const bad = [];
      for (const a of document.querySelectorAll('a[href]')) {
        const was = a.outerHTML, href = a.href; let at = null;
        addEventListener('click', e => { at = a.href; e.preventDefault(); }, { once: true });
        a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        if ((at !== null && at !== href) || a.outerHTML !== was) bad.push([href, at]);
      }
      return bad;
    });
    same(bad, [], start); await ctx.close();
  }
});

test('only our own pages, nothing that a link has already, and nothing strange', async b => {
  const long = 'a'.repeat(501), { ctx, page } = await visit(b, `/pe-teachers/?${AD}&gclid=${'b'.repeat(500)}&wbraid=${long}&gbraid=a%20b&utm_term=%3Cb%3E&utm_id=&other=1`);
  const OK = `${AD}&gclid=${'b'.repeat(500)}`, IDS = `fbclid=TEST123&gclid=${'b'.repeat(500)}`;
  const cases = [
    ['/app?court=padel&play=x#there', `/app?court=padel&play=x&${OK}#there`],
    ['/app', `/app?${OK}`], ['/clubs/', `/clubs/?${OK}`], ['/login.html?checkout=club', `/login.html?checkout=club&${OK}`],
    ['/app?utm_source=shared_board&utm_medium=x', `/app?utm_source=shared_board&utm_medium=x&${IDS}`],
    ['/app?fbclid=OWN', `/app?fbclid=OWN&${OK.replace('&fbclid=TEST123', '')}`],
    ['/app?note=a%20b+c&x', `/app?note=a%20b+c&x&${OK}`],
    ['/s?p=abc', '/s?p=abc'], ['/s/abc', '/s/abc'], ['/app#s=abc', '/app#s=abc'], ['#prices', null], ['/assets/og.png', '/assets/og.png'], ['/api/x', '/api/x'], ['/match-chart', '/match-chart'], ['/match-chart/', '/match-chart/'], ['/.netlify/functions/x', '/.netlify/functions/x'],
    ['https://example.com/app', 'https://example.com/app'], ['mailto:a@example.com', 'mailto:a@example.com'],
  ];
  for (const [href, want] of cases) for (const [type, button] of [['click', 0], ['auxclick', 1]]) {
    await page.evaluate(h => { document.getElementById('t')?.remove(); const a = document.createElement('a'); a.id = 't'; a.setAttribute('href', h); a.innerHTML = '<b>x</b>'; document.body.append(a); }, href);
    const got = await goesTo(page, ['#t', type, button]);
    same(got.at.replace(BASE, ''), want === null ? new URL(page.url()).pathname + new URL(page.url()).search + href : want, `${type} on ${href}`);
    assert(got.left, `${href} is changed for good`);
  }
  await ctx.close();
});

test('the middle button opens the board in a new tab, with the reference', async b => {
  const { ctx, page } = await visit(b, `/football-tactics-board/?${AD}`);
  const [tab] = await Promise.all([ctx.waitForEvent('page'), toBoard(page, 'court').click({ button: 'middle' })]);
  await boardReady(tab); same(given(tab.url()), AD, 'the new tab'); same(given(page.url()), AD, 'this one'); await ctx.close();
});

test('to a price, sign in and on to the board', async b => {
  const { ctx, page } = await visit(b, `/pe-teachers/?${AD}`);
  await page.click('.plans a[href*="checkout=pro"]'); await page.waitForURL(/login\.html/); same(given(page.url()), AD, 'sign-in page');
  await signedIn(page);
  await page.waitForURL(/courtdraw-app|\/app/); same(given(page.url()), AD, 'the board after it'); await ctx.close();
});

test('sign in from the board and back', async b => {
  const { ctx, page } = await visit(b, `/app?court=padel&${AD}`); await boardReady(page);
  await page.evaluate(() => openAccountMenu()); await page.waitForURL(/login\.html/);
  await signedIn(page); await page.waitForURL(/\/app\?/);
  const u = new URL(page.url()); same([u.searchParams.get('court'), given(u.href)], ['padel', AD], 'back on the board'); await ctx.close();
});

test('what a coach shares never carries it, and neither does a shared play', async b => {
  const { ctx, page } = await visit(b, `/app?court=padel&${AD}`, { storage: { courtdraw_free_court: 'padel' } }); await boardReady(page);
  await page.evaluate(() => shareBoard()); await page.waitForFunction(() => window.__copied.length);
  const [link] = await page.evaluate(() => window.__copied);
  assert(new URL(link).pathname === '/s' && !/TEST123|utm_|fbclid/.test(decodeURIComponent(atob(decodeURIComponent(link.split('p=')[1]))) + link), link);
  // No clipboard: the link is then in the address bar, to be copied from there.
  await page.evaluate(() => { window.__noClipboard = true; shareBoard(); }); await page.waitForFunction(() => location.hash.startsWith('#s='));
  same(given(page.url()), '', 'the address to copy'); same(new URL(page.url()).searchParams.get('court'), 'padel', 'the court');
  // Facebook adds its own to every link, so also to a shared play.
  await page.goto('about:blank'); await page.goto(`${BASE}/app?fbclid=TEST123${new URL(link).searchParams.get('p') ? '#s=' + new URL(link).searchParams.get('p') : ''}`); await boardReady(page);
  assert(await page.evaluate(() => document.body.classList.contains('share-view')), 'not the shared play');
  assert(!/fbclid/.test((await goesTo(page, ['#share-footer-cta', 'click', 0])).at), 'the invitation carries it');
  await ctx.close();
});

test('a blocker stops the script of the cookie question: plays, sharing and sign-in still work', async b => {
  const { ctx, page, errors } = await visit(b, `/app?play=basketball_give_and_go&${AD}`, { block: '**/src/privacy-choice.js' }); await boardReady(page);
  await page.waitForFunction(() => !new URLSearchParams(location.search).has('play') && state.courtId === 'basketball_half');
  await page.evaluate(() => { window.__noClipboard = true; shareBoard(); }); await page.waitForFunction(() => location.hash.startsWith('#s='));
  await page.evaluate(() => { location.href = signInPage(); }); await page.waitForURL(/login\.html/);
  await signedIn(page); await page.waitForURL(/\/app\?court=basketball_half/);
  assert(!errors.length, errors.join()); await ctx.close();
});

const only = process.argv[2];
let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only));
const say = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n')[0]}`); };
for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  let b;
  try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) say(0, engine, e); else console.log(`  – ${engine} is not here`); continue; }
  const q = [...run];
  await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) { const t = q.shift(); try { await tried(t, engine, b, b); say(1, `${engine}: ${t.name}`); } catch (e) { say(0, `${engine}: ${t.name}`, e); } } }));
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
