// The cookie choice: Google Analytics and the Meta pixel load only after the
// visitor accepts, and everything else works the same after a refusal.
//
// Every outside address is stubbed. The stand-ins for the two trackers behave
// like the real ones where it matters here: they set their cookies, send a hit
// for every event, and go quiet when told to. What Google and Meta do with a
// hit is not tested.
//
// Run: node tests/cookie-choice.mjs            all of it
//      SHOTS=<folder> node tests/cookie-choice.mjs   also writes screenshots

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync, execFileSync } from 'node:child_process';
import os from 'node:os';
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
const SHOTS = process.env.SHOTS || '';
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (a, b, msg) => assert(JSON.stringify(a) === JSON.stringify(b), `${msg || ''}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const wait = ms => new Promise(r => setTimeout(r, ms));

// ── The site, served the way netlify.toml does ───────────────────────────────
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const CLEAN = { '/app': '/courtdraw-app.html', '/privacy': '/privacy.html', '/terms': '/terms.html', '/community': '/community.html' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  p = CLEAN[p] || p;
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const PORT = srv.address().port;
const BASE = `http://localhost:${PORT}`;
const browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP *.courtdraw.test 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });

// ── Stand-ins ────────────────────────────────────────────────────────────────
// The stand-ins send to .test addresses, which exist nowhere.
const TRACKER = /(google-analytics|googletagmanager|analytics\.google|doubleclick|googleadservices|facebook|fbcdn)\./;
const parent = `location.hostname.endsWith('.test') ? '; domain=.courtdraw.test' : ''`;
const GTAG = `(() => {
  const id = 'G-9NZSFKFV1N', off = () => window['ga-disable-' + id];
  const hit = (n) => { if (off()) return;
    document.cookie = '_ga=GA1.1.1234567890.1700000000; path=/' + (${parent});
    document.cookie = '_ga_9NZSFKFV1N=GS1.1.x; path=/' + (${parent});
    new Image().src = 'https://google-analytics.test/g/collect?en=' + n; };
  const run = (a) => { if (a[0] === 'config') { window.__gaConfig = a[2]; hit('page_view'); } if (a[0] === 'event') hit(a[1]); };
  const q = window.dataLayer; q.forEach(run);
  const push = q.push.bind(q); q.push = (...x) => { x.forEach(run); return push(...x); };
  addEventListener('visibilitychange', () => hit('user_engagement'));
})()`;
const FBQ = `(() => {
  let revoked = false;
  const run = (a) => { if (a[0] === 'consent') revoked = a[1] === 'revoke'; if (!/^track/.test(a[0]) || revoked) return;
    document.cookie = '_fbp=fb.1.1.1; path=/' + (${parent});
    new Image().src = 'https://facebook.test/tr?with=' + encodeURIComponent(JSON.stringify([a[0], ...a.slice(2)])) + '&ev=' + a[1]; };
  // A test may have put a broken one in its place by now: then nobody is listening.
  if (fbq.queue) { fbq.callMethod = (...a) => run(a); fbq.queue.forEach(a => run([...a])); fbq.queue.length = 0; }
})()`;
const AUTH = `
const user = () => { const u = localStorage.getItem('test_uid'); return u && { uid: u, email: 'coach@example.com', providerData: [], getIdToken: async () => 'tok' }; };
const cbs = [];
const signIn = async () => { localStorage.setItem('test_uid', 'u1'); cbs.forEach(f => f(user())); return { user: user(), isNew: localStorage.getItem('test_new') === '1' }; };
export const getAuth = () => ({ get currentUser() { return user(); }, authStateReady: async () => {} });
export const onAuthStateChanged = (a, f) => { cbs.push(f); setTimeout(() => f(user()), 0); return () => {}; };
export const createUserWithEmailAndPassword = signIn, signInWithEmailAndPassword = signIn, signInWithPopup = signIn;
export const getAdditionalUserInfo = r => ({ isNewUser: r.isNew }), signOut = async () => localStorage.removeItem('test_uid');
export const setPersistence = async () => {}, sendPasswordResetEmail = async () => {}, updateProfile = async () => {};
export const browserLocalPersistence = {}, browserSessionPersistence = {}, indexedDBLocalPersistence = {}, initializeAuth = getAuth;
export class GoogleAuthProvider { setCustomParameters() {} }`;
const STORE = `
const read = k => JSON.parse(localStorage.getItem('doc_' + k) || 'null');
export const getFirestore = () => ({}), collection = () => ({}), onSnapshot = () => () => {}, arrayUnion = () => ({});
export const doc = (db, ...p) => p.join('/');
export const getDoc = async k => ({ exists: () => !!read(k), data: () => read(k) || {} });
export const getDocs = async () => ({ forEach() {}, docs: [], empty: true });
export const setDoc = async (k, d, o) => localStorage.setItem('doc_' + k, JSON.stringify(o && o.merge ? { ...read(k), ...d } : d));
export const deleteDoc = async () => {};`;

const KEY = 'courtdraw_privacy_choice';
const choice = (c, ago = 0) => JSON.stringify({ v: 1, choice: c, at: new Date(Date.now() - ago).toISOString() });
const BAR = '#pc-bar', YES = '#pc-yes', NO = '#pc-no';

/** One visitor. `hits` is every request to Google Analytics or Meta. */
async function visitor(o = {}) {
  const [width, height] = o.size || [1280, 760], touch = width < 1000;
  const base = o.base || BASE;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block',
    deviceScaleFactor: SHOTS ? 2 : 1 });
  const hits = [], calls = [], errors = [];
  const js = (r, body) => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body });
  await ctx.route(u => u.origin !== base, r => r.abort());
  await ctx.route(TRACKER, r => {
    const u = r.request().url(); hits.push(u);
    if (u.includes('googletagmanager.com/gtag/js')) return js(r, GTAG);
    if (u.includes('fbevents.js')) return js(r, FBQ);
    return r.fulfill({ status: 204, body: '' });
  });
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    js(r, u.includes('auth') ? AUTH : u.includes('firestore') ? STORE : 'export const initializeApp = () => ({});');
  });
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => {
    const q = r.request();
    calls.push({ name: new URL(q.url()).pathname.split('/').pop(), method: q.method(), body: q.postData() });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(q.url().includes('checkout') ? { url: 'https://stripe.test/pay' } : { plays: [], tactics: [], members: [], total: 0 }) });
  });
  await ctx.route('https://stripe.test/**', r => r.fulfill({ contentType: 'text/html', body: '<h1>STRIPE</h1>' }));
  if (o.block) await ctx.route(o.block, r => r.abort());
  await ctx.addInitScript((s) => { try { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch {} },
    o.firstVisit ? {} : { cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'tennis_singles', ...o.storage });
  if (o.init) await ctx.addInitScript(o.init);
  if (o.cookies) await ctx.addCookies(o.cookies);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  const go = async (p) => { await page.goto(base + p, { waitUntil: 'load' }); await wait(150); };
  const trackers = async () => (await ctx.cookies()).map(c => c.name).filter(n => /^_(ga|gid|gat|gcl|fb)/.test(n)).sort();
  const events = () => hits.filter(u => /collect\?en=|\/tr\?/.test(u)).map(u => u.split('=').pop());
  return { ctx, page, hits, calls, errors, go, trackers, events };
}
const appReady = page => page.waitForFunction(() => document.querySelector('.player-token') && typeof window.__signInWithGoogleInline === 'function');
const visible = (page, sel = BAR) => page.locator(sel).isVisible();
/** Nothing of Google Analytics or Meta: no request, no cookie. */
async function clean(v, msg) {
  same(v.hits, [], `${msg}, requests`);
  same(await v.trackers(), [], `${msg}, cookies`);
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

// ── Every page ───────────────────────────────────────────────────────────────
const PAGES = execSync("git ls-files '*.html'", { cwd: ROOT, encoding: 'utf8' }).split('\n')
  .filter(f => f && !f.startsWith('tests/') && !f.startsWith('drafts/')).map(f => '/' + f.replace(/index\.html$/, ''));
const NO_TRACKERS = ['/community.html', '/profile.html', '/withdraw.html'];   // they never had any, and do not get any now
const NOT_A_PAGE = ['/embed.html'];                         // shown inside other people's sites, sets nothing
const META = ['/', '/courtdraw-app.html', '/club-admin.html', '/success.html'];
const TYPES = ['/', '/padel-tactics-board/', '/pe-teachers/', '/sports/', '/guides/', '/guides/tennis-drill-diagrams-for-coaches/', '/compare/', '/clubs/',
  '/login.html', '/privacy', '/terms', '/courtdraw-app.html', '/success.html?session_id=cs_test&plan=pro&trial=true', '/club-admin.html', '/join-club.html', '/404.html'];
async function inParallel(list, n, fn) {
  const q = [...list], bad = [];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const x = q.shift(); try { await fn(x); } catch (e) { bad.push(`${x}: ${e.message}`); } } }));
  assert(!bad.length, bad.join('\n      '));
}

test('all pages: nothing loads before a choice, and the choice is offered', async () => {
  assert(PAGES.length > 55, `only ${PAGES.length} pages found`);
  await inParallel(PAGES, 6, async (p) => {
    const v = await visitor({ cookies: [['_ga', 'GA1.1.1.1'], ['_ga_9NZSFKFV1N', 'x'], ['_fbp', 'x']].map(([name, value]) => ({ name, value, domain: 'localhost', path: '/' })) });
    await v.go(p);
    if (NOT_A_PAGE.includes(p)) { same(v.hits, [], 'requests'); return v.ctx.close(); }
    await clean(v, 'before a choice, with cookies left from an earlier visit');
    same(await visible(v.page), !NO_TRACKERS.includes(p), 'bar shown');
    const links = await v.page.locator('[data-cookie-settings]').count();
    assert(links > 0, 'no "Cookie settings" link');
    await v.ctx.close();
  });
});

test('no page and no page template loads a tracker by itself', async () => {
  const files = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => /\.(html|js|py)$/.test(f) && !f.startsWith('tests/'));
  const bad = files.filter(f => f !== 'src/privacy-choice.js' && /googletagmanager\.com|connect\.facebook\.net|facebook\.com\/tr/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  same(bad, [], 'files');
});

test('the privacy page says what the code does, and has nothing left to fill in', async () => {
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const page = read('privacy.html').replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  assert(!/to be added|\[[^\]]*\]|lawyer/i.test(page), 'a note to ourselves is on the page');
  assert(read('netlify/functions/weekly-digest.js').includes('digestSentMonth === thisMonth'), 'the digest is no longer monthly');
  assert(/a monthly email about your plays/.test(page) && !/weekly/i.test(page), 'the digest is monthly');
  assert(/reminders if you have not drawn a play or planned a session yet/.test(page), 'when reminders are sent');
  assert(/email:\s+profileData\.email/.test(read('netlify/functions/get-club-members.js')) && /members and their email addresses/.test(page), 'who sees the email address of a club member');
  assert(/share by link is contained in the link/.test(page), 'shared boards');
});

test('the privacy page says who runs CourtDraw, and only the legal pages do', async () => {
  const files = execFileSync('git', ['grep', '-l', 'Csíki-hegyek', '--', '.', ':!tests'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');
  const legal = ['privacy.html', 'terms.html', 'drafts/terms.html'];
  assert(files.includes('privacy.html') && files.every(f => legal.includes(f)), files.join(', '));
  const who = fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8').split('1. Who we are')[1].split('<h2>')[0];
  assert(/<strong>Netlify<\/strong>: hosts the site and its server functions\. Netlify, Inc\., 101 2nd Street, San Francisco, CA 94105, USA, <a href="mailto:privacy@netlify\.com">/.test(fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8')), 'the hosting provider');
  assert(/Alexandre Grigaut e\.v\., 1118 Budapest, Csíki-hegyek utca, and/.test(who), 'exactly the approved details');
});

test('running a page generator brings no tracker back', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'generators-'));
  try {
    fs.cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
    const APP = 'courtdraw-app.html';   // the generators count the courts in it
    fs.copyFileSync(path.join(ROOT, APP), path.join(dir, APP));
    for (const [cmd, file] of [['node', 'generate-seo-pages.js'], ['python3', 'generate-seo-pages.py'], ['python3', 'generate-guides.py']]) {
      if (!fs.existsSync(path.join(dir, 'scripts', file))) continue;
      for (const f of fs.readdirSync(dir)) if (f !== 'scripts' && f !== APP) fs.rmSync(path.join(dir, f), { recursive: true });
      execFileSync(cmd, [path.join(dir, 'scripts', file)], { cwd: dir, stdio: 'pipe' });
      const pages = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.html') && f !== APP);
      assert(pages.length >= 2, `${file} wrote ${pages.length} pages`);
      for (const p of pages) {
        const html = fs.readFileSync(path.join(dir, p), 'utf8');
        assert(!/googletagmanager|gtag\('config'|connect\.facebook|facebook\.com\/tr/.test(html), `${file} puts a tracker in ${p}`);
        assert(html.includes('<script src="/src/privacy-choice.js">') && html.includes('data-cookie-settings'), `${file}: no choice in ${p}`);
      }
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the Meta pixel is only on the pages the privacy page names', () => {
  same(PAGES.filter(p => /<script[^>]*privacy-choice\.js[^>]*data-meta/.test(fs.readFileSync(path.join(ROOT, p.replace(/\/$/, '/index.html')), 'utf8'))).sort(), [...META].sort(), 'pages with the pixel');
});

test('each page type: accept loads what the page had before, and it lasts', async () => {
  await inParallel(TYPES, 5, async (p) => {
    const v = await visitor();
    await v.go(p);
    await v.page.click(YES); await wait(250);
    const meta = META.includes(p.split('?')[0]);
    assert(!await visible(v.page), 'the bar must go');
    same([...new Set(v.events())].filter(e => /page_?view/i.test(e)).sort(), meta ? ['PageView', 'page_view'] : ['page_view'], 'page views');
    same(await v.trackers(), ['_ga', '_ga_9NZSFKFV1N', ...(meta ? ['_fbp'] : [])].sort(), 'cookies');
    v.hits.length = 0;
    await v.page.reload(); await wait(250);
    assert(!await visible(v.page), 'asked again after a reload');
    assert(v.events().includes('page_view') && v.events().includes('PageView') === meta, `after a reload: ${v.events()}`);
    same(v.errors, [], 'page errors');
    await v.ctx.close();
  });
});

test('each page type: refuse loads nothing, now or after a reload', async () => {
  await inParallel(TYPES, 5, async (p) => {
    const v = await visitor();
    await v.go(p);
    await v.page.click(NO); await wait(200);
    assert(!await visible(v.page), 'the bar must go');
    await clean(v, 'after refusing');
    await v.page.reload(); await wait(200);
    assert(!await visible(v.page), 'asked again after a reload');
    await clean(v, 'after a reload');
    same(v.errors, [], 'page errors');
    await v.ctx.close();
  });
});

// ── The choice itself ────────────────────────────────────────────────────────
test('the two buttons look the same and are easy to tap', async () => {
  for (const size of [[390, 760], [844, 390], [1280, 760]]) for (const p of ['/', '/courtdraw-app.html', '/login.html']) {
    const v = await visitor({ size });
    await v.go(p);
    const [no, yes] = await v.page.evaluate((s) => s.map(q => {
      const e = document.querySelector(q), c = getComputedStyle(e), b = e.getBoundingClientRect();
      return { w: Math.round(b.width), h: Math.round(b.height), y: Math.round(b.y), style: [c.color, c.backgroundColor, c.borderColor, c.borderWidth, c.fontSize, c.fontWeight, c.opacity], on: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth };
    }), [NO, YES]);
    same(no, yes, `${p} at ${size}`);
    assert(no.h >= 44 && no.w >= 64 && no.on, `${p} at ${size}: ${JSON.stringify(no)}`);
    same(await v.page.locator(`${BAR} button`).allInnerTexts(), ['Refuse', 'Accept'], 'words');
    await v.ctx.close();
  }
});

test('events from before the choice are never sent later', async () => {
  const v = await visitor();
  await v.go('/courtdraw-app.html'); await appReady(v.page);
  await v.page.evaluate(() => openPaywall('x', 'early'));
  await v.page.evaluate(() => closeModal('modal-paywall'));
  await v.page.click(YES); await wait(250);
  same(v.events().filter(e => !/page_?view/i.test(e)), [], 'events');
  await v.page.evaluate(() => gtag('event', 'later')); await wait(100);
  assert(v.events().includes('later'), 'events after the choice must arrive');
  await v.ctx.close();
});

test('changed to refuse: it all stops, cookies go, and stays that way', async () => {
  for (const p of ['/', '/community.html', '/courtdraw-app.html']) {
    const v = await visitor({ storage: { [KEY]: choice('yes'), test_uid: 'u1' } });
    await v.go('/'); await wait(200);
    assert((await v.trackers()).length === 3, 'set-up: cookies expected');
    await v.go(p); v.hits.length = 0;
    if (p.includes('app')) { await appReady(v.page); await v.page.evaluate(() => openAccountMenu()); }
    await v.page.locator('[data-cookie-settings]:visible').last().click();
    await v.page.locator(BAR).waitFor();
    assert(/accepted/i.test(await v.page.locator(BAR).innerText()), 'the current choice should be named');
    v.hits.length = 0;
    await v.page.click(NO); await wait(600);
    await clean(v, `${p}, after the change`);
    await v.go('/'); await v.page.mouse.wheel(0, 500); await wait(150);
    await clean(v, `${p}, next page`);
    await v.ctx.close();
  }
});

test('changed to accept: it starts', async () => {
  const v = await visitor({ storage: { [KEY]: choice('no') } });
  await v.go('/'); await clean(v, 'refused');
  await v.page.locator('footer [data-cookie-settings]').first().click();
  await v.page.locator(BAR).waitFor();
  assert(await v.page.evaluate(() => document.querySelector('#pc-bar').getBoundingClientRect().top >= 0 && document.querySelector('#pc-bar').contains(document.activeElement)), 'the question must come into view and take the focus');
  assert(/refused/i.test(await v.page.locator(BAR).innerText()), 'the current choice should be named');
  await v.page.click(YES); await wait(200);
  same(v.events().sort(), ['PageView', 'page_view'], 'events');
  await v.ctx.close();
});

test('another open tab stops too, without reloading', async () => {
  const v = await visitor({ storage: { [KEY]: choice('yes') } });
  await v.go('/');
  const other = await v.ctx.newPage();
  await other.goto(BASE + '/courtdraw-app.html'); await appReady(other);
  await other.evaluate(() => { window.__same = 1; });
  await v.page.evaluate(() => openCookieSettings());
  await v.page.click(NO); await wait(500);
  v.hits.length = 0;
  await other.evaluate(() => { gtag('event', 'x'); fbq('track', 'Y'); }); await wait(150);
  assert(await other.evaluate(() => window.__same === 1), 'the other tab was reloaded');
  await clean(v, 'other tab');
  await v.ctx.close();
});

test('cookies set for the whole domain are removed as well', async () => {
  const v = await visitor({ base: `http://www.courtdraw.test:${PORT}` });
  await v.go('/'); await v.page.click(YES); await wait(250);
  assert((await v.ctx.cookies()).some(c => c.name === '_ga' && c.domain === '.courtdraw.test'), 'set-up: a domain cookie expected');
  await v.page.evaluate(() => openCookieSettings());
  await v.page.click(NO); await wait(500);
  same(await v.trackers(), [], 'cookies');
  await v.ctx.close();
});

test('asked again after six months, or if the record makes no sense', async () => {
  const day = 86400000;
  for (const [stored, asks] of [[choice('yes', 170 * day), false], [choice('no', 170 * day), false], [choice('yes', 190 * day), true], [choice('no', 190 * day), true],
    ['yes', true], ['{"v":1,"choice":"yes"}', true], ['{"v":0,"choice":"yes","at":"2099-01-01"}', true], [choice('maybe'), true]]) {
    const v = await visitor({ storage: { [KEY]: stored } });
    await v.go('/terms');
    same(await visible(v.page), asks, stored);
    if (asks) await clean(v, stored);
    await v.ctx.close();
  }
});

test('blocked storage or a blocked script: no tracking, and the page works', async () => {
  const noStore = await visitor({ init: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }) });
  await noStore.go('/'); await clean(noStore, 'storage blocked');
  await noStore.page.click(NO); await wait(100);
  assert(!await visible(noStore.page), 'the bar must go for this page');
  await clean(noStore, 'storage blocked, refused');
  await noStore.ctx.close();

  const noScript = await visitor({ block: '**/src/privacy-choice.js' });
  await noScript.go('/courtdraw-app.html'); await appReady(noScript.page);
  await noScript.page.evaluate(() => openPaywall('x', 'y'));
  same(noScript.errors, [], 'page errors');
  await clean(noScript, 'script blocked');
  await noScript.ctx.close();
});

test('community pages offer the setting without gaining trackers', async () => {
  const v = await visitor({ storage: { [KEY]: choice('yes') } });
  for (const p of NO_TRACKERS) { await v.go(p); same(v.hits, [], p); }
  await v.ctx.close();
});

test('a trial start still reaches both, for someone who accepted', async () => {
  const v = await visitor({ storage: { [KEY]: choice('yes') } });
  await v.go('/success.html?session_id=cs_test&plan=pro&trial=true&interval=year&value=49'); await wait(200);
  assert(v.events().includes('pro_trial_start') && v.events().includes('StartTrial'), String(v.events()));
  await v.ctx.close();
});

// ── The steps before a trial, for Meta ───────────────────────────────────────
// Only what happens after "Accept" is reported, without any detail.
/** What Meta was sent besides page views: [name, call, anything added to it]. */
const toMeta = v => v.hits.filter(u => u.includes('facebook.test/tr?')).map(u => { const q = new URL(u).searchParams; return [q.get('ev'), ...JSON.parse(q.get('with'))]; }).filter(e => e[0] !== 'PageView');
const SIGNED_UP = ['CompleteRegistration', 'track'], CHECKOUT = ['InitiateCheckout', 'track'], DREW = ['FirstDraw', 'trackCustom'];
const stored = page => page.evaluate(() => [localStorage, sessionStorage].flatMap(x => Object.keys(x)).filter(k => /meta|fbq/i.test(k)));
const NEW = { test_new: '1' }, SAID_YES = { [KEY]: choice('yes') };
async function openApp(v) { await v.go('/courtdraw-app.html'); await appReady(v.page); await wait(200); }
async function stroke(page) {
  await page.addStyleTag({ content: '.player-token{pointer-events:none!important}#mc-card{display:none!important}' });
  await page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); setTool('arrow'); });
  const n = await page.evaluate(() => state.objects.length), b = await page.locator('#drawing-canvas').boundingBox();
  const x = b.x + b.width * 0.4, y = b.y + b.height * 0.4;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 50, { steps: 5 }); await page.mouse.up(); await wait(150);
  same(await page.evaluate(() => state.objects.length), n + 1, 'set-up: a drawing');
}
const SIGN_UPS = {
  'login page, email': async (v) => {
    await v.go('/login.html?mode=signup');
    await v.page.fill('#signup-email', 'coach@example.com'); await v.page.fill('#signup-password', 'a-long-password');
    await v.page.locator('#signup-form input[type=checkbox], #terms-check, .terms-row input').first().check();
    await v.page.click('#signup-btn'); await v.page.waitForURL(u => !u.pathname.includes('login'), { waitUntil: 'load' });
  },
  'login page, Google': async (v) => { await v.go('/login.html'); await v.page.evaluate(() => handleGoogleSignin()); await v.page.waitForURL(u => !u.pathname.includes('login'), { waitUntil: 'load' }); },
  'invitation link': async (v) => { await v.go('/join-club.html?c=club1'); await v.page.evaluate(() => handleJoin()); },
  'invitation code': async (v) => { await v.go('/join-club.html'); await v.page.evaluate(() => { document.querySelector('#code-input').value = 'ABC123'; return handleCodeJoin(); }); },
  'app, email': async (v) => { await openApp(v); await v.page.evaluate(() => window.__createAccountWithEmail('coach@example.com', 'a-long-password')); },
  'app, Google': async (v) => { await openApp(v); await v.page.evaluate(() => window.__signInWithGoogleInline()); },
};
const each = fn => inParallel(Object.keys(SIGN_UPS), 3, fn);

test('Meta: a new account is reported once, wherever it was made', async () => {
  await each(async (how) => {
    const v = await visitor({ storage: { ...SAID_YES, ...NEW } });
    await SIGN_UPS[how](v); await wait(200);
    if (how.startsWith('invitation')) {
      assert(!v.hits.some(u => /fbevents|facebook\.test/.test(u)), 'the pixel must not be loaded on this page');
      same(await stored(v.page), ['courtdraw_meta_signup'], 'the note for the next page');
      await v.go('/terms'); same(toMeta(v), [], 'a page without the pixel');
      await v.go('/');
    }
    same(toMeta(v), [SIGNED_UP], 'reported');
    same(await stored(v.page), [], 'the note is used up');
    await v.go('/'); await v.page.reload(); await wait(150);
    same(toMeta(v), [SIGNED_UP], 'and not again');
    same(v.errors, [], 'page errors');
    await v.ctx.close();
  });
});

test('Meta: the sign-in page itself never loads the pixel', async () => {
  const v = await visitor({ storage: { ...SAID_YES, ...NEW } });
  await v.page.route(u => u.pathname === '/', r => r.fulfill({ contentType: 'text/html', body: 'home, without scripts' }));
  await SIGN_UPS['login page, email'](v); await wait(150);
  assert(v.events().includes('sign_up'), 'set-up: Google is told on the page itself');
  assert(!v.hits.some(u => /fbevents|facebook\.test/.test(u)), 'Meta was contacted');
  same(await v.page.evaluate(() => sessionStorage.getItem('courtdraw_meta_signup')), '1', 'the note says nothing about the person');
  await v.ctx.close();
});

test('Meta: signing in to an account that exists is not a new account', async () => {
  await inParallel(Object.keys(SIGN_UPS).filter(k => !k.includes('email')), 3, async (how) => {
    const v = await visitor({ storage: SAID_YES });
    await SIGN_UPS[how](v); await wait(150);
    same(await stored(v.page), [], 'note');
    await v.go('/');
    same(toMeta(v), [], 'events');
    await v.ctx.close();
  });
  const v = await visitor({ storage: { ...SAID_YES, ...NEW } });
  await v.go('/login.html');
  await v.page.fill('#signin-email', 'coach@example.com'); await v.page.fill('#signin-password', 'a-long-password');
  await v.page.click('#signin-btn'); await v.page.waitForURL(u => !u.pathname.includes('login'), { waitUntil: 'load' }); await wait(150);
  same(toMeta(v), [], 'signed in with a password');
  await v.ctx.close();
});

test('Meta: the first drawing is reported once per browser', async () => {
  const v = await visitor({ storage: SAID_YES });
  await openApp(v);
  await stroke(v.page); await stroke(v.page);
  same(toMeta(v), [DREW], 'two drawings');
  await v.page.reload(); await appReady(v.page); await wait(200);
  await stroke(v.page);
  same(toMeta(v), [DREW], 'after a reload');
  same(v.events().filter(e => e === 'first_draw').length, 2, 'Google stays once per page load');
  same(v.errors, [], 'page errors');
  await v.ctx.close();
});

test('Meta: a checkout is reported when it opens, and not when it is refused', async () => {
  const signedIn = { test_uid: 'u1', 'doc_users/u1': JSON.stringify({ plan: 'free', username: 'c' }) };
  for (const refused of [false, true]) {
    const v = await visitor({ storage: { ...SAID_YES, ...signedIn } });
    if (refused) await v.ctx.route('**/api/create-checkout-session', r => r.fulfill({ status: 409, contentType: 'application/json', body: '{"error":"already_subscribed","plan":"pro"}' }));
    await openApp(v); await v.page.waitForFunction(() => window.__currentUser);
    await v.page.evaluate(() => { startCheckout('proYearly'); });
    if (!refused) await v.page.waitForURL('https://stripe.test/**');
    await wait(300);   // the pixel's request may be noted a moment after the page is there
    same(toMeta(v), refused ? [] : [CHECKOUT], refused ? 'refused' : 'opened');
    same(v.events().includes('begin_checkout'), !refused, 'as for Google');
    await v.ctx.close();
  }
});

test('Meta: without a yes nothing is sent or kept, also not after a later yes', async () => {
  for (const c of [null, 'no']) await each(async (how) => {
    const v = await visitor({ storage: { ...NEW, ...(c ? { [KEY]: choice(c) } : {}) } });
    await SIGN_UPS[how](v); await wait(150);
    same(await stored(v.page), [], 'kept after the sign-up');
    await openApp(v); await stroke(v.page);
    same(await stored(v.page), [], 'kept after the drawing');
    await v.page.waitForFunction(() => window.__currentUser);
    await v.page.evaluate(() => { startCheckout('club'); }); await v.page.waitForURL('https://stripe.test/**');
    await openApp(v);
    await clean(v, `answer: ${c}`);
    same(await v.page.evaluate(() => typeof window.fbq), 'undefined', 'a queue');
    if (c) await v.page.evaluate(() => openCookieSettings());
    await v.page.click(YES); await wait(200);
    await v.go('/'); await openApp(v);
    same(toMeta(v), [], 'after a later yes');
    same(v.errors, [], 'page errors');
    await v.ctx.close();
  });
});

test('Meta: a drawing from before the yes is not reported in the same visit', async () => {
  const v = await visitor();
  await openApp(v); await stroke(v.page);
  await v.page.click(YES); await wait(200);
  await stroke(v.page);
  same(toMeta(v), [], 'events');
  await v.ctx.close();
});

test('Meta: nothing is reported from an address that holds a play', async () => {
  const v = await visitor({ storage: { ...SAID_YES, ...NEW } });
  await openApp(v);
  await v.page.evaluate(() => { location.hash = '#s=a-play'; });
  await stroke(v.page);
  await v.page.evaluate(() => window.__createAccountWithEmail('coach@example.com', 'a-long-password'));
  await v.page.evaluate(() => { startCheckout('club'); }); await v.page.waitForURL('https://stripe.test/**');
  same(toMeta(v), [], 'events');
  await v.go('/courtdraw-app.html#s=a-play');
  same(toMeta(v), [], 'opened from a shared link');
  await v.go('/');
  same(toMeta(v), [SIGNED_UP], 'the new account, from the next page');
  await v.ctx.close();
});

test('Meta: changed to refuse, what was kept is deleted', async () => {
  const v = await visitor({ storage: { ...SAID_YES, ...NEW } });
  await openApp(v); await stroke(v.page);
  same(await stored(v.page), ['courtdraw_meta_first_draw'], 'set-up: known in this browser');
  await SIGN_UPS['invitation link'](v); await wait(100);
  same((await stored(v.page)).length, 2, 'set-up: and a note for the next page');
  await v.page.evaluate(() => openCookieSettings());
  await v.page.click(NO); await wait(400);
  same(await stored(v.page), [], 'kept');
  v.hits.length = 0;
  await v.go('/'); await openApp(v); await stroke(v.page);
  await clean(v, 'afterwards'); same(await stored(v.page), [], 'kept afterwards');
  await v.ctx.close();
});

test('Meta: a blocked, missing or broken pixel stops nothing', async () => {
  const broken = () => { window.addEventListener('DOMContentLoaded', () => { window.fbq = () => { throw new Error('broken'); }; }); };
  const cases = { blocked: { block: '**://connect.facebook.net/**' }, missing: { block: '**/src/privacy-choice.js' }, broken: { init: broken },
    'no sessionStorage': { init: () => Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }) } };
  await inParallel(Object.keys(cases), 2, async (name) => {
    for (const how of ['login page, email', 'invitation link', 'app, email']) {
      const v = await visitor({ storage: { ...SAID_YES, ...NEW }, ...cases[name] });
      await SIGN_UPS[how](v); await wait(150);
      if (how === 'invitation link') assert(await visible(v.page, '#success-card'), `${how}: not joined`);
      await openApp(v); await v.page.waitForFunction(() => window.__currentUser);
      await stroke(v.page);
      await v.page.evaluate(() => { startCheckout('proMonthly'); }); await v.page.waitForURL('https://stripe.test/**');
      same(v.errors, [], `${how}: page errors`);
      await v.ctx.close();
    }
  });
});

// ── After a refusal everything works ─────────────────────────────────────────
const drawArrow = page => page.evaluate(() => { state.objects.push({ type: 'arrow', x1: 100, y1: 100, x2: 220, y2: 160, points: [{ x: 100, y: 100 }, { x: 220, y: 160 }], color: '#ffffff', width: 3 }); redrawAll(); });

test('after a refusal: sign in, draw, save, reload, check out', async () => {
  const v = await visitor({ storage: { 'doc_users/u1': JSON.stringify({ plan: 'free', email: 'coach@example.com', username: 'coach', gaClientId: '1.1' }) } });
  await v.go('/login.html');
  await v.page.click(NO);
  await v.page.fill('#signin-email', 'coach@example.com'); await v.page.fill('#signin-password', 'a-long-password');
  await v.page.click('#signin-btn');
  await v.page.waitForURL(u => !u.pathname.includes('login'), { timeout: 8000 });
  await v.go('/courtdraw-app.html'); await appReady(v.page);
  await v.page.waitForFunction(() => window.__currentUser);
  await drawArrow(v.page);
  await v.page.locator('button[title="Save tactic"]').click();
  await v.page.locator('#modal-save-quick button[onclick*=quickSaveTactic]').click(); await wait(300);
  same(await v.page.evaluate(() => state.savedTactics.filter(t => !t._tutorial).length), 1, 'saved');
  await v.page.reload(); await appReady(v.page); await wait(300);
  same(await v.page.evaluate(() => state.savedTactics.filter(t => !t._tutorial).length), 1, 'saved, after a reload');
  assert(v.calls.some(c => c.name === 'forget-analytics-id' && c.method === 'POST'), 'the analytics number kept from an earlier checkout must be dropped');
  await v.page.evaluate(() => { startCheckout('proYearly'); });
  await v.page.waitForURL('https://stripe.test/**', { timeout: 8000 });
  const sent = JSON.parse(v.calls.find(c => c.name === 'create-checkout-session').body);
  same([sent.priceId?.startsWith('price_'), sent.gaClientId, sent.analyticsConsent], [true, '', false], 'checkout');
  await clean(v, 'the whole visit');
  same(v.errors, [], 'page errors');
  await v.ctx.close();
});

test('after accepting, the checkout carries the visit number', async () => {
  const v = await visitor({ storage: { [KEY]: choice('yes'), test_uid: 'u1', 'doc_users/u1': JSON.stringify({ plan: 'free', username: 'c', gaClientId: '1.1' }) } });
  await v.go('/courtdraw-app.html'); await appReady(v.page); await v.page.waitForFunction(() => window.__currentUser); await wait(300);
  await v.page.evaluate(() => { startCheckout('club'); });
  await v.page.waitForURL('https://stripe.test/**', { timeout: 8000 });
  const sent = JSON.parse(v.calls.find(c => c.name === 'create-checkout-session').body);
  same([sent.gaClientId, sent.analyticsConsent], ['1234567890.1700000000', true], 'checkout');
  assert(!v.calls.some(c => c.name === 'forget-analytics-id'), 'nothing to forget');
  await v.ctx.close();
});

test('changing the choice in the app keeps an unsaved drawing', async () => {
  for (const court of ['tennis_singles', 'padel']) {
    const v = await visitor({ storage: { [KEY]: choice('yes') } });
    await v.go('/courtdraw-app.html'); await appReady(v.page); await wait(400);
    await v.page.evaluate((c) => switchCourt(c), court); await wait(700);
    await drawArrow(v.page);
    await v.page.evaluate(() => openCookieSettings());
    await v.page.click(NO); await wait(300); await appReady(v.page); await wait(700);
    same(await v.page.evaluate(() => [state.courtId, state.objects.length]), [court, 1], 'board');
    await clean({ ...v, hits: [] }, 'after');
    await v.ctx.close();
  }
});

test('debug mode still reaches Google Analytics, and only when asked for', async () => {
  for (const [q, on] of [['', undefined], ['?debug_mode=1', true]]) {
    const v = await visitor({ storage: { [KEY]: choice('yes') } });
    await v.go('/courtdraw-app.html' + q);
    same(await v.page.evaluate(() => (window.__gaConfig || {}).debug_mode), on, q);
    await v.ctx.close();
  }
});

// ── It covers nothing ────────────────────────────────────────────────────────
/** What of `sel` is under the bar. The tap area of the header buttons is 2.5px
 *  taller than the header itself on a phone held sideways, hence the 3. */
const covered = (page, sel) => page.evaluate((sel) => {
  const bar = document.querySelector('#pc-bar').getBoundingClientRect(), out = [];
  if (!bar.height) return ['no bar'];
  for (const e of document.querySelectorAll(sel)) {
    const b = e.getBoundingClientRect();
    if (!b.width || !b.height || getComputedStyle(e).visibility === 'hidden') continue;
    if (b.bottom > bar.top + 0.5 && b.top < bar.bottom - 3 && b.right > bar.left && b.left < bar.right) out.push(`${e.id || e.className || e.tagName} is under the bar`);
  }
  return out;
}, sel);
const usable = (page, sel) => page.evaluate((sel) => {
  const e = [...document.querySelectorAll(sel)].find(x => x.offsetWidth); if (!e) return 'not there';
  e.scrollIntoView({ block: 'center' });
  const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
  return t && (t === e || e.contains(t)) ? 'ok' : `covered by ${t && (t.id || t.className || t.tagName)}`;
}, sel);
const bars = (page, on) => page.evaluate(async (on) => {
  const cls = innerWidth > innerHeight ? 'ls-chrome-visible' : 'pt-chrome-visible';
  if (window.__bars) clearInterval(window.__bars);
  const set = () => document.body.classList.toggle(cls, on);
  set(); window.__bars = setInterval(set, 20);
  await new Promise(r => setTimeout(r, 450));
}, on);

for (const size of [[390, 760], [844, 390], [1280, 760]]) {
  const at = size.join('x');
  test(`${at}: on the board, no tool, player or button is covered`, async () => {
    const v = await visitor({ size, storage: { courtdraw_visits: JSON.stringify({ n: 5, seen: 1 }) } });
    await v.go('/courtdraw-app.html'); await appReady(v.page); await wait(500);
    assert(await visible(v.page), 'bar expected');
    assert(!await visible(v.page, '#mc-card'), 'the Match Chart card should wait its turn');
    for (const court of ['tennis_singles', 'football']) {
      await v.page.evaluate((c) => switchCourt(c), court); await wait(700);
      await bars(v.page, false);
      same(await covered(v.page, '.player-token, #court-container, #pt-bottom-hint, #pt-top-hint'), [], `${court}, bars closed`);
      const players = await v.page.evaluate(() => [...document.querySelectorAll('.player-token')].filter(e => { const b = e.getBoundingClientRect(); return b.top < -1 || b.bottom > innerHeight + 1 || b.left < -1 || b.right > innerWidth + 1; }).length);
      same(players, 0, `${court}: players off the screen`);
      if (court === 'tennis_singles') await shot(v.page, `app-${at}`);
      await bars(v.page, true);
      same(await covered(v.page, '#app-header, #app-header button, #toolbar, #toolbar button, #phase-bar, #toolbar-pin-btn'), [], `${court}, bars open`);
      if (court === 'tennis_singles') await shot(v.page, `app-${at}-bars-open`);
    }
    for (const b of [YES, NO]) same(await usable(v.page, b), 'ok', `${b} with the bars open`);
    await v.page.click(NO); await wait(400);
    same(await v.page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--mc-h').trim() || '0px'), '0px', 'the board takes its place back');
    await v.ctx.close();
  });

  test(`${at}: the trial buttons and the sign-in form are free`, async () => {
    const v = await visitor({ size });
    await v.go('/courtdraw-app.html'); await appReady(v.page);
    await v.page.evaluate(() => openPaywall('All 3 free saves used.', 'save_cap')); await wait(400);
    for (const b of ['.pw-pick [value="proYearly"]', '.pw-pick [value="proMonthly"]', '#modal-paywall [onclick="startPicked()"]']) same(await usable(v.page, b), 'ok', b);
    await shot(v.page, `trial-${at}`);
    await v.page.locator('#modal-paywall [onclick="startPicked()"]').first().click();
    await v.page.locator('#paywall-signin').waitFor({ state: 'visible' }); await wait(200);
    same(await usable(v.page, '#paywall-signin button'), 'ok', 'sign-in step');

    await v.go('/login.html');
    await shot(v.page, `login-${at}`);
    same(await covered(v.page, '.logo-wrap, .card, .card input, .card button'), [], 'login page');
    for (const s of ['#signin-email', '#signin-password', '#signin-btn', '#google-btn']) same(await usable(v.page, s), 'ok', s);
    assert(await v.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'login page scrolls sideways');

    await v.go('/');
    await shot(v.page, `home-${at}`);
    same(await covered(v.page, 'nav, nav a, h1'), [], 'home page');
    // The menu must also fit with a wider font than the one on this computer.
    await v.page.addStyleTag({ content: 'nav, nav * { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: .02em }' });
    same(await covered(v.page, 'nav, nav a, h1'), [], 'home page, wider font');
    assert(await v.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'home page scrolls sideways');
    await v.page.evaluate(() => document.querySelector('#pricing').scrollIntoView()); await wait(200);
    same(await covered(v.page, '#pricing, #pricing a, #pricing button, nav'), [], 'pricing');
    await v.ctx.close();
  });
}

for (const size of [[390, 760], [844, 390], [1280, 760]]) {
  const at = size.join('x');
  test(`${at}: on a first visit the question can be answered above the welcome and the court picker`, async () => {
    const free = async (v, sheet) => {
      await v.page.waitForSelector(`${sheet}.open`); await wait(300);
      for (const e of [YES, NO, '#pc-bar p', '#pc-bar a']) same(await usable(v.page, e), 'ok', `${sheet}: ${e}`);
      same(await covered(v.page, `${sheet} .modal-sheet, ${sheet} button, ${sheet} a, ${sheet} input`), [], sheet);
      same(await usable(v.page, `${sheet} .modal-close`), 'ok', `${sheet}: close`);
    };
    for (const answerAt of ['#modal-welcome', '#modal-court-picker', 'never']) {
      const v = await visitor({ size, firstVisit: true });
      await v.go('/courtdraw-app.html'); await appReady(v.page);
      await v.page.waitForSelector('#modal-welcome.open'); await wait(300);
      same(await v.page.evaluate(() => { const s = document.querySelector('#modal-welcome .modal-sheet').getBoundingClientRect();
        return ['.welcome-cta', '.welcome-signin a'].filter(q => { const b = document.querySelector(q).getBoundingClientRect(); return b.bottom > Math.min(s.bottom, innerHeight) || b.top < s.top; }); }), [], 'cut off in the welcome');
      assert(await v.page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.welcome-title')); const t = r.getBoundingClientRect(), x = document.querySelector('#modal-welcome .modal-close').getBoundingClientRect(); return x.bottom <= t.top || x.left >= t.right; }), 'the X touches the title');
      await free(v, '#modal-welcome');
      await shot(v.page, `first-1-welcome-${at}`);
      if (answerAt === '#modal-welcome') { await v.page.click(NO); same(await visible(v.page, '#modal-welcome .modal-sheet'), true, 'the welcome stays'); }
      await v.page.click('.welcome-cta');
      if (answerAt !== '#modal-welcome') await free(v, '#modal-court-picker');
      await shot(v.page, `first-2-picker-${at}`);
      if (answerAt === '#modal-court-picker') { await v.page.click(YES); assert(v.hits.length, 'accepted'); }
      await v.page.locator('#court-grid-container .court-card').first().click(); await wait(300);
      same(await visible(v.page, '#modal-court-picker'), false, 'a court can be chosen');
      same(await visible(v.page), answerAt === 'never', 'the question stays until it is answered');
      same(v.errors, [], 'page errors');
      await v.ctx.close();
    }
  });
}

test('no sheet or full-screen list of the app covers the question', async () => {
  for (const size of [[390, 760], [844, 390], [1280, 760]]) {
    const v = await visitor({ size });
    await v.go('/courtdraw-app.html'); await appReady(v.page);
    const layers = await v.page.evaluate(() => [...document.querySelectorAll('.modal-backdrop, #community-library-modal, #pro-library-modal, #pwa-ios-modal')].map(e => e.id));
    assert(layers.length > 10, String(layers));
    for (const id of layers) {
      await v.page.evaluate((id) => document.getElementById(id).classList.add('open', 'visible'), id);
      same(await v.page.evaluate((id) => getComputedStyle(document.getElementById(id)).display, id), 'flex', id);
      for (const e of [YES, NO]) same(await usable(v.page, e), 'ok', `${size} ${id}: ${e}`);
      same(await v.page.evaluate((id) => { const b = document.getElementById(id).firstElementChild.getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.top >= document.getElementById('pc-bar').getBoundingClientRect().bottom - 1; }, id), true, `${size} ${id}: whole, below the question`);
      await v.page.evaluate((id) => document.getElementById(id).classList.remove('open', 'visible'), id);
    }
    await v.ctx.close();
  }
});

test('on a phone the question is one short row, and shows the padel players with the bars open', async () => {
  const v = await visitor({ size: [390, 760] });
  await v.go('/courtdraw-app.html'); await appReady(v.page);
  const height = (await v.page.locator(BAR).boundingBox()).height;
  assert(height <= 68, `${height}px high`);
  await shot(v.page, 'tennis-390x760');
  for (const court of ['padel', 'football', 'rugby_union']) {
    await v.page.evaluate(c => switchCourt(c), court); await wait(700); await bars(v.page, true);
    if (court === 'padel') await shot(v.page, 'padel-390x760-bars-open');
    const hidden = await v.page.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect();
      const top = Math.max(box('#pc-bar').bottom, box('#app-header').bottom), bottom = Math.min(box('#phase-bar').top, box('#toolbar').top);
      return [...document.querySelectorAll('.player-token')].filter(e => { const b = e.getBoundingClientRect(); return b.top < top - 1 || b.bottom > bottom + 1 || b.left < -1 || b.right > innerWidth + 1; })
        .map(e => `${e.textContent.trim()} ${Math.round(e.getBoundingClientRect().top)} (free: ${Math.round(top)}-${Math.round(bottom)})`);
    });
    same(hidden, [], `${court}: players under the bars`);
  }
  await v.ctx.close();
});

test('the other boxes on phones wait: install banner, trial notice moves down', async () => {
  const v = await visitor({ size: [390, 760], init: () => { localStorage.removeItem('pwa_banner_dismissed'); }, storage: { test_uid: 'u1',
    'doc_users/u1': JSON.stringify({ plan: 'pro', username: 'c', isTrialing: true, trialEndsAt: new Date(Date.now() + 86400000).toISOString() }) } });
  await v.go('/courtdraw-app.html'); await appReady(v.page); await wait(1800);
  assert(!await visible(v.page, '#pwa-banner'), 'install banner must wait');
  if (await visible(v.page, '#trial-banner')) same(await covered(v.page, '#trial-banner, #trial-banner button'), [], 'trial notice');
  await v.ctx.close();
});

// ── Where to change it ───────────────────────────────────────────────────────
test('the app offers it signed in and signed out', async () => {
  for (const uid of ['', 'u1']) for (const size of [[390, 760], [1280, 760]]) {
    const v = await visitor({ size, storage: { [KEY]: choice('no'), ...(uid && { test_uid: uid }) } });
    await v.go('/courtdraw-app.html'); await appReady(v.page); await wait(300);
    await bars(v.page, true);
    if (uid) await v.page.locator('#btn-account').click();
    const link = uid ? '#account-menu [data-cookie-settings]' : '#toolbar [data-cookie-settings]';
    if (!uid && !await visible(v.page, link)) await v.page.click('#tb-more-toggle');
    await v.page.locator(link).scrollIntoViewIfNeeded();
    if (SHOTS && uid) await shot(v.page, `menu-${size.join('x')}`);
    await v.page.locator(link).click();
    await v.page.locator(BAR).waitFor();
    if (uid) assert(!await visible(v.page, '#account-menu'), 'the menu should close');
    await v.page.click(NO); assert(!await visible(v.page), 'the bar must go');
    await v.ctx.close();
  }
});

// ── What the privacy page says ───────────────────────────────────────────────
test('the privacy page names what the site really uses', async () => {
  const v = await visitor({ storage: { [KEY]: choice('no') } });
  await v.go('/privacy#cookies');
  const text = await v.page.locator('.container').innerText();
  for (const w of ['Google Analytics', 'Meta', 'Stripe', 'Firebase', 'Netlify', 'Resend', 'Google Fonts', 'Bunny Fonts', 'GeoJS', '_ga', '_fbp', 'Courtdraw.info@gmail.com']) assert(text.includes(w), `"${w}" is missing`);
  for (const w of ['do not use tracking cookies', 'anonymous, aggregated', 'exclusively', 'before being deleted']) assert(!text.includes(w), `"${w}" is not true of this site`);
  assert(await v.page.locator('#cookies').count() === 1, 'the footer links to #cookies');
  await v.page.locator('.container [data-cookie-settings]').first().click();
  assert(await visible(v.page), 'the page must offer the setting');
  await shot(v.page, 'privacy');
  await v.ctx.close();
});

let failed = 0;
const only = process.argv[2];
for (const t of tests.filter(t => !only || t.name.includes(only))) {
  try { await t.fn(); console.log(`  ok    ${t.name}`); }
  catch (e) { failed++; console.log(`  FAIL  ${t.name}\n        ${e.message.split('\n').slice(0, 12).join('\n        ')}`); }
}
await browser.close(); srv.close();
const ran = tests.filter(t => !only || t.name.includes(only)).length;
console.log(`\n${ran - failed}/${ran} passed`);
process.exit(failed ? 1 : 0);
