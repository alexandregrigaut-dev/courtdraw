// Does the first tap on "Continue with Google" open Google's window?
//
// Seen on a real iPhone on 24 Dec 2026: the first tap gave auth/popup-blocked,
// the second worked. Safari blocks a window that opens after a wait, so the
// question is what happens between the tap and window.open.
//
// These tests run the real Firebase SDK, the version the pages load, with a
// slow connection in front of it. Only Google's own servers are replaced. The
// other test files use a stand-in for Firebase, and a stand-in only knows what
// its author believes about Firebase, which is how this bug was first
// misunderstood.
//
// What this cannot prove: Playwright's WebKit is not Safari on an iPhone, and
// it does not block windows the way Safari does. So the tests do not ask "was
// it blocked?". They ask something stricter: did window.open run in the same
// task as the tap, with no timer, network or storage step in between?
//
// Needs, besides Playwright:  npm install --no-save firebase@10.12.2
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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = fs.readFileSync(path.join(ROOT, 'login.html'), 'utf8')
  .match(/firebasejs\/([\d.]+)\/firebase-auth\.js/)[1];
let SDK;
try { SDK = path.dirname(require.resolve('firebase/package.json')); }
catch { throw new Error(`The Firebase SDK is missing. Install it:  npm install --no-save firebase@${VERSION}`); }
const installed = JSON.parse(fs.readFileSync(path.join(SDK, 'package.json'), 'utf8')).version;
if (installed !== VERSION) {
  throw new Error(`The pages load Firebase ${VERSION} but ${installed} is installed here`);
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
               '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png',
               '.webmanifest':'application/manifest+json', '.ico':'image/x-icon', '.txt':'text/plain' };

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'
             + ' (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// Google's iframe library, reduced to the calls Firebase makes. It answers the
// sign-in like Google does: by a message carrying the popup's own event id.
const GAPI = `
window.gapi = {
  load: (name, o) => o.callback(),
  iframes: {
    CROSS_ORIGIN_IFRAMES_FILTER: 'all',
    getContext: () => ({ open: (o, cb) => cb({
      restyle: () => Promise.resolve(),
      ping: done => { done(); return Promise.resolve([]); },
      register: (name, fn) => { window.__authEvent = fn; },
      // Later, as a real message is. Firebase throws after handling this one,
      // whatever the answer, and expects nobody to be listening.
      send: (t, m, cb) => setTimeout(() => { try { cb([{ webStorageSupport: true }]); } catch {} }, 0),
    }) }),
  },
};
window[new URL(document.currentScript.src).searchParams.get('onload')]();
`;

const FIRESTORE = `
export function getFirestore(){ return {}; }
export function doc(db, col, id){ return { col, id }; }
export function collection(){ return {}; }
export function onSnapshot(){ return () => {}; }
export async function getDoc(ref){
  const d = ref && ref.col === 'users' ? { email:'coach@example.com', plan:'free', username:'c' } : null;
  return { exists: () => !!d, data: () => d || {} };
}
export async function getDocs(){ return { forEach(){}, docs:[], empty:true }; }
export async function setDoc(){} export async function deleteDoc(){}
export const arrayUnion = () => ({});
`;

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const ID_TOKEN = `${b64({ alg:'none' })}.${b64({ sub:'u1', user_id:'u1', iat:now, exp:now + 3600,
  firebase:{ sign_in_provider:'google.com' } })}.x`;

let base, browser;
const wait = ms => new Promise(r => setTimeout(r, ms));

async function open(url, o = {}) {
  const ctx = await browser.newContext({ userAgent: IPHONE, viewport: { width: 390, height: 844 } });
  const json = (r, body) => r.fulfill({ status:200, contentType:'application/json', body: JSON.stringify(body) });
  // Anything not named below must not leave this machine.
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  await ctx.route('**://www.gstatic.com/firebasejs/**', async r => {
    await wait(o.sdkMs ?? 700);
    const f = path.basename(new URL(r.request().url()).pathname);
    await r.fulfill({ status:200, contentType:'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: f === 'firebase-firestore.js' ? FIRESTORE : fs.readFileSync(path.join(SDK, f), 'utf8') }).catch(() => {});
  });
  await ctx.route('**://apis.google.com/**', async r => {
    await wait(o.gapiMs ?? 1500);
    await r.fulfill({ status:200, contentType:'text/javascript', body: GAPI }).catch(() => {});
  });
  await ctx.route('**://identitytoolkit.googleapis.com/**', r => {
    const u = r.request().url();
    if (u.includes('signInWithIdp')) return json(r, { idToken: ID_TOKEN, refreshToken:'r', expiresIn:'3600',
      localId:'u1', email:'coach@example.com', providerId:'google.com', isNewUser:false, rawUserInfo:'{}' });
    if (u.includes('accounts:lookup')) return json(r, { users:[{ localId:'u1', email:'coach@example.com',
      emailVerified:true, providerUserInfo:[{ providerId:'google.com', rawId:'g1', email:'coach@example.com' }] }] });
    return json(r, { authorizedDomains:['127.0.0.1'] });
  });
  await ctx.route('**/api/**', r => json(r, r.request().url().includes('get-club-info') ? { clubName:'Test Club' } : {}));
  await ctx.route('**/.netlify/functions/**', r => json(r, {}));

  const page = await ctx.newPage();
  page.__errs = [];
  page.on('pageerror', e => page.__errs.push(String(e).slice(0, 160)));
  await page.addInitScript(({ blocked }) => {
    localStorage.setItem('cd_welcomed', '1');
    localStorage.setItem('cd_visit_count', '3');
    localStorage.setItem('courtdraw_free_court', 'tennis_singles');
    window.__opens = [];
    let taps = 0, sameTask = false;
    // Two probes, because either kind of queued work means the tap's own task
    // is over by the time it runs.
    document.addEventListener('click', () => {
      taps += 1; sameTask = true;
      setTimeout(() => { sameTask = false; }, 0);
      const c = new MessageChannel();
      c.port1.onmessage = () => { sameTask = false; };
      c.port2.postMessage(0);
    }, true);
    window.open = url => {
      window.__opens.push({ sameTask, taps });
      if (blocked) return null;
      const eventId = new URL(url).searchParams.get('eventId');
      setTimeout(() => window.__authEvent({ authEvent: { type:'signInViaPopup', eventId,
        urlResponse:'https://courtdraw.firebaseapp.com/__/auth/handler?code=1', sessionId:'s',
        postBody:null, tenantId:null } }), 60);
      return { closed:false, focus(){}, close(){ this.closed = true; } };
    };
  }, { blocked: !!o.blocked });
  page.__t0 = Date.now();
  await page.goto(base + url, { waitUntil: 'commit' });
  return { ctx, page };
}

const events = (page, name) => page.evaluate(n => (window.dataLayer || [])
  .map(e => [...(e.length === undefined ? [] : e)])
  .filter(e => e[0] === 'event' && e[1] === n).map(e => e[2]), name);

// Every page with a Google button, and how someone reaches it.
const PAGES = [
  { name: 'login.html', page: 'login', url: '/login.html', btn: '#google-btn', busy: /Preparing/ },
  { name: 'the club invite', page: 'join_club', url: '/join-club.html?c=club_1', btn: '#join-btn', busy: /Preparing/ },
  { name: 'the club code', page: 'join_club', url: '/join-club.html', btn: '#code-card .btn-accent', busy: /Preparing/,
    before: p => p.fill('#code-input', 'ABC123') },
  { name: 'the paywall', page: 'app', url: '/courtdraw-app.html', btn: '#paywall-google-btn', busy: /Preparing/,
    before: async p => {
      await p.waitForFunction(() => typeof startCheckout === 'function');
      await p.evaluate(() => startCheckout('proYearly', 'test'));
    } },
];

for (const P of PAGES) {
  test(`${P.name}: the first tap opens Google in the same task, on a slow connection`, async () => {
    const { ctx, page } = await open(P.url);
    if (P.before) await P.before(page);
    await page.waitForSelector(P.btn, { state: 'visible' });
    assert(await page.isDisabled(P.btn), 'the button must hold while Firebase starts');
    assert(P.busy.test(await page.textContent(P.btn)), 'and say so');
    // Playwright taps the moment the button allows it, sooner than anyone could.
    await page.click(P.btn, { timeout: 8000 });
    await page.waitForFunction(() => window.__opens.length > 0, null, { timeout: 4000 });
    const [first] = await page.evaluate(() => window.__opens);
    assert(first.sameTask, 'something ran between the tap and window.open: Safari would block this');
    assert((await events(page, 'signin_error')).length === 0, 'and nothing may be reported as failed');
    assert(!page.__errs.length, `page errors: ${page.__errs.join(' | ')}`);
    await ctx.close();
  });

  test(`${P.name}: a blocked window gives the real code and a way out`, async () => {
    const { ctx, page } = await open(P.url, { blocked: true, sdkMs: 0, gapiMs: 0 });
    if (P.before) await P.before(page);
    await page.click(P.btn, { timeout: 8000 });
    await page.waitForFunction(() => /Google did not open/.test(document.body.innerText), null, { timeout: 4000 });
    const text = await page.evaluate(() => document.body.innerText);
    assert(/Google did not open\. Tap again, or use your email\./.test(text), 'the agreed sentence');
    assert(!/allow pop-?ups/i.test(text), 'and never "allow pop-ups"');
    const errs = await events(page, 'signin_error');
    assert(errs.length === 1, `one signin_error, got ${errs.length}`);
    assert(errs[0].error === 'auth/popup-blocked' && errs[0].method === 'google' && errs[0].page === P.page,
      `real code, method and page, got ${JSON.stringify(errs[0])}`);
    assert(!/coach@|u1|blocked by/i.test(JSON.stringify(errs[0])), 'nothing personal and no message text');
    assert(new URL(page.url()).pathname === new URL(base + P.url).pathname, 'still on the same page');
    assert(await page.isEnabled(P.btn), 'and the button works again');
    await ctx.close();
  });
}

test('the wait never lasts more than 5 seconds, even if Google never answers', async () => {
  const { ctx, page } = await open('/login.html', { gapiMs: 60000 });
  await page.waitForSelector('#google-btn');
  await page.waitForFunction(() => !document.getElementById('google-btn').disabled, null, { timeout: 9000 });
  const ms = Date.now() - page.__t0;
  assert(ms > 3500, `it should have waited for Firebase, only took ${ms}`);
  assert(ms < 6500, `5 seconds plus page load at most, took ${ms}`);
  await ctx.close();
});

test('login.html: a tap before the page has its code is answered, not ignored', async () => {
  const { ctx, page } = await open('/login.html', { sdkMs: 60000 });
  await page.waitForSelector('#google-btn');
  await page.click('#google-btn', { timeout: 8000 });
  assert(await page.isVisible('#error-msg'), 'a message must appear');
  assert(/use your email/.test(await page.textContent('#error-msg')), 'with a way forward');
  await ctx.close();
});

// Where Firebase really kept the session: sessionStorage dies with the tab.
const where = page => page.evaluate(() => ({
  local:   Object.keys(localStorage).some(k => k.startsWith('firebase:authUser')),
  session: Object.keys(sessionStorage).some(k => k.startsWith('firebase:authUser')) }));

for (const stay of [true, false]) {
  test(`"Stay signed in" ${stay ? 'on' : 'off'} is what a Google sign-in really does`, async () => {
    // next= keeps it on a page that does nothing, so the result can be read.
    const { ctx, page } = await open('/login.html?next=/robots.txt', { sdkMs: 0, gapiMs: 0 });
    await page.waitForSelector('#google-btn:not([disabled])');
    // Unticked right before the tap, with no pause for Firebase to catch up.
    if (!stay) await page.uncheck('#remember-me');
    await page.click('#google-btn');
    await page.waitForURL(u => u.pathname === '/robots.txt', { timeout: 8000 });
    const w = await where(page);
    assert(w.local === stay && w.session === !stay, `stored in ${JSON.stringify(w)}`);

    if (!stay) {
      await page.goto(`${base}/login.html?next=/robots.txt`, { waitUntil: 'commit' });
      await page.waitForURL(u => u.pathname === '/robots.txt', { timeout: 8000 });
      const again = await where(page);
      assert(!again.local && again.session,
        `opening login.html again must not make it permanent: ${JSON.stringify(again)}`);
    }
    await ctx.close();
  });
}

// ── Run ──────────────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404); return res.end('nf');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
base = `http://127.0.0.1:${server.address().port}`;

let passed = 0, failed = 0;
for (const engine of ['chromium', 'webkit']) {
  try { browser = await pw[engine].launch(); }
  catch (e) {
    // Never silent: a skipped engine must not look like a passing one. In CI
    // it is a failure, because the workflow installs both.
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${tests.length} tests did NOT run`);
    continue;
  }
  for (const { name, fn } of tests) {
    try { await tried({ name, fn }, engine, browser); console.log(`  ✓ [${engine}] ${name}`); passed++; }
    catch (e) { console.log(`  ✗ [${engine}] ${name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
  }
  await browser.close();
}
server.close();
console.log(`${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
