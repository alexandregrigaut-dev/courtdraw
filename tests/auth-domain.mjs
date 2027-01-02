// Google sign-in on courtdraw.app instead of courtdraw.firebaseapp.com.
//
// These run the real Firebase SDK under the site's real address. Only Google's
// servers are replaced. What they cannot see is Netlify itself: whether
// /__/auth/* really reaches Firebase, and with which headers, has to be checked
// on a deployed site.
//
// Needs, besides Playwright:  npm install --no-save firebase@10.12.2
// Run: node tests/auth-domain.mjs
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
let SDK;
try { SDK = path.dirname(require.resolve('firebase/package.json')); }
catch { throw new Error('The Firebase SDK is missing. Install it:  npm install --no-save firebase@10.12.2'); }

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json',
               '.svg':'image/svg+xml', '.png':'image/png', '.txt':'text/plain' };

const LIVE = 'courtdraw.app', OLD = 'courtdraw.firebaseapp.com';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'
             + ' (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// Google's iframe library, reduced to what Firebase calls. It notes the address
// of the helper page Firebase asks for.
const GAPI = `
window.gapi = { load: (n, o) => o.callback(), iframes: { CROSS_ORIGIN_IFRAMES_FILTER: 'all',
  getContext: () => ({ open: (o, cb) => { window.__iframeUrl = o.url; return cb({
    restyle: () => Promise.resolve(),
    ping: done => { done(); return Promise.resolve([]); },
    register: (name, fn) => { window.__authEvent = fn; },
    send: (t, m, cb) => setTimeout(() => { try { cb([{ webStorageSupport: true }]); } catch {} }, 0),
  }); } }) } };
window[new URL(document.currentScript.src).searchParams.get('onload')]();
`;
const FIRESTORE = `
export const getFirestore = () => ({}), collection = () => ({}), onSnapshot = () => () => {}, arrayUnion = () => ({});
export const doc = (db, col, id) => ({ col, id });
export async function getDoc(ref){
  const d = ref && ref.col === 'users' ? { email:'coach@example.com', plan:'free', username:'c' } : null;
  return { exists: () => !!d, data: () => d || {} };
}
export async function getDocs(){ return { forEach(){}, docs:[], empty:true }; }
export async function setDoc(){} export async function deleteDoc(){}
`;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const ID_TOKEN = `${b64({ alg:'none' })}.${b64({ sub:'u1', user_id:'u1', iat:now, exp:now + 3600,
  firebase:{ sign_in_provider:'google.com' } })}.x`;

let browser, base, port;

/** A browser in which https://<host>/ is this repository. */
async function site(host, o = {}) {
  const ctx = await browser.newContext({ userAgent: IPHONE, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const json = (r, body) => r.fulfill({ contentType:'application/json', body: JSON.stringify(body) });
  await ctx.route('**/*', r => r.abort());
  await ctx.route(`https://${host}/**`, r => {
    const p = new URL(r.request().url()).pathname;
    if (p.startsWith('/api/') || p.startsWith('/.netlify/')) return json(r, {});
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: 'nf' });
    // The site as it was before the address changed.
    if (p === '/src/firebase.js' && o.before) {
      const src = read('src/firebase.js'), was = src.replace(/const authDomain = .*;/, 'const authDomain = FIREBASE_AUTH_DOMAIN;');
      assert(was !== src, 'the "before" version could not be made');
      return r.fulfill({ contentType: 'text/javascript', body: was });
    }
    return r.fulfill({ contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route('**://www.gstatic.com/firebasejs/**', async r => {
    await wait(o.slowMs || 0);
    const f = path.basename(new URL(r.request().url()).pathname);
    await r.fulfill({ contentType:'text/javascript', headers: { 'access-control-allow-origin': '*' },
      body: f === 'firebase-firestore.js' ? FIRESTORE : fs.readFileSync(path.join(SDK, f), 'utf8') }).catch(() => {});
  });
  await ctx.route('**://apis.google.com/**', async r => {
    await wait(o.slowMs || 0);
    await r.fulfill({ contentType:'text/javascript', body: GAPI }).catch(() => {});
  });
  await ctx.route('**://identitytoolkit.googleapis.com/**', r => {
    const u = r.request().url();
    if (u.includes('signInWithIdp')) return json(r, { idToken: ID_TOKEN, refreshToken:'r', expiresIn:'3600',
      localId:'u1', email:'coach@example.com', providerId:'google.com', isNewUser:false, rawUserInfo:'{}' });
    if (u.includes('accounts:lookup')) return json(r, { users:[{ localId:'u1', email:'coach@example.com',
      emailVerified:true, providerUserInfo:[{ providerId:'google.com', rawId:'g1', email:'coach@example.com' }] }] });
    return json(r, { authorizedDomains:[host] });
  });
  await ctx.addInitScript(() => {
    localStorage.setItem('cd_welcomed', '1');
    localStorage.setItem('courtdraw_free_court', 'tennis_singles');
    window.__opens = [];
    let sameTask = false;
    document.addEventListener('click', () => {
      sameTask = true;
      setTimeout(() => { sameTask = false; }, 0);
      const c = new MessageChannel(); c.port1.onmessage = () => { sameTask = false; }; c.port2.postMessage(0);
    }, true);
    window.open = url => {
      window.__opens.push({ url: String(url), sameTask });
      const u = new URL(url);
      setTimeout(() => window.__authEvent({ authEvent: { type:'signInViaPopup', eventId: u.searchParams.get('eventId'),
        urlResponse: u.origin + u.pathname + '?code=1', sessionId:'s', postBody:null, tenantId:null } }), 60);
      return { closed:false, focus(){}, close(){ this.closed = true; } };
    };
  });
  const page = await ctx.newPage();
  return { ctx, page, now: () => { o.before = false; } };
}
const tapGoogle = page => page.click('#google-btn:not([disabled])', { timeout: 9000 });

for (const [host, want] of [[LIVE, LIVE], ['deploy-preview-1--courtdraw-app.netlify.app', OLD],
                            ['localhost', OLD], ['www.courtdraw.app', OLD], ['courtdraw.app.example.com', OLD]]) {
  test(`${host} signs in through ${want}`, async () => {
    const { page } = await site(host);
    // Not finishing the sign-in keeps the page here, to be read.
    await page.addInitScript(() => { const o = window.open; window.open = u => { o(u); window.__authEvent = () => {}; return { closed:false, focus(){}, close(){} }; }; });
    await page.goto(`https://${host}/login.html`);
    await tapGoogle(page);
    await page.waitForFunction(() => window.__opens.length);
    const r = await page.evaluate(() => ({ popup: window.__opens[0].url, iframe: window.__iframeUrl }));
    assert(r.popup.startsWith(`https://${want}/__/auth/handler?`), `the window went to ${r.popup.slice(0, 70)}`);
    assert(r.iframe.startsWith(`https://${want}/__/auth/iframe?`), `the helper page came from ${r.iframe.slice(0, 70)}`);
  });
}

test('on courtdraw.app the first tap still opens Google in the same task, on a slow connection', async () => {
  const { page } = await site(LIVE, { slowMs: 900 });
  await page.goto(`https://${LIVE}/login.html?next=/robots.txt`, { waitUntil: 'commit' });
  await page.waitForSelector('#google-btn');
  await page.evaluate(() => { const o = window.open; window.open = u => { const w = o(u); sessionStorage.first = JSON.stringify(window.__opens[0]); return w; }; });
  await tapGoogle(page);
  await page.waitForURL(u => u.pathname === '/robots.txt', { timeout: 8000 });
  const first = JSON.parse(await page.evaluate(() => sessionStorage.first));
  assert(first.sameTask, 'something ran between the tap and window.open: Safari would block this');
});

for (const stay of [true, false]) {
  test(`someone signed in before the change is still signed in after it ("Stay signed in" ${stay ? 'on' : 'off'})`, async () => {
    const s = await site(LIVE, { before: true });
    await s.page.goto(`https://${LIVE}/login.html?next=/robots.txt`);
    await s.page.waitForSelector('#google-btn:not([disabled])');
    if (!stay) await s.page.uncheck('#remember-me');
    await s.page.evaluate(() => { const o = window.open; window.open = u => { sessionStorage.first = u; return o(u); }; });
    await tapGoogle(s.page);
    await s.page.waitForURL(u => u.pathname === '/robots.txt', { timeout: 8000 });
    assert((await s.page.evaluate(() => sessionStorage.first)).startsWith(`https://${OLD}/`), 'the "before" half did not use the old address');

    s.now();
    await s.page.goto(`https://${LIVE}/courtdraw-app.html`);
    await s.page.waitForFunction(() => window.__currentUser?.uid === 'u1', null, { timeout: 8000 })
      .catch(() => { throw new Error('they were signed out'); });
  });
}

// ── netlify.toml ─────────────────────────────────────────────────────────────
const blocks = kind => read('netlify.toml').split(/^\[\[/m).filter(b => b.startsWith(`${kind}]]`))
  .map(b => Object.fromEntries([...b.matchAll(/^\s*([\w-]+)\s*=\s*"?(.*?)"?\s*$/gm)].map(m => [m[1], m[2]])));
const matches = (rule, p) => new RegExp('^' + rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
  .replace(/\*/g, '.*').replace(/:\w+/g, '[^/]+') + '$').test(p);

test('netlify.toml: nothing else catches Firebase\'s sign-in pages', () => {
  const rules = blocks('redirects').filter(r => !r.from.startsWith('http'));
  assert(rules.length > 40, `only ${rules.length} rules were read`);
  for (const f of ['handler', 'handler.js', 'iframe', 'iframe.js', 'experiments.js']) {
    const hit = rules.find(r => matches(r.from, `/__/auth/${f}`));
    assert(hit?.to === `https://${OLD}/__/auth/:splat` && hit.status === '200', `/__/auth/${f} goes to ${JSON.stringify(hit)}`);
  }
  assert(!fs.existsSync(path.join(ROOT, '__')), 'a real /__/ folder would be served instead of the rule');
});

// Netlify leaves these headers off passed-through pages today, so this is about
// what would happen if it stopped doing that.
test('if Netlify ever adds our headers to /__/auth/, our own pages can still frame it', async () => {
  const csp = blocks('headers').find(h => h.for === '/__/auth/*')?.['Content-Security-Policy'];
  assert(csp, 'there is no header rule for /__/auth/*');
  assert(blocks('headers').filter(h => 'Content-Security-Policy' in h).length === 2, 'framing was opened somewhere else too');
  extraHeaders = { 'X-Frame-Options': 'DENY', 'Content-Security-Policy': csp };
  const framed = async (from) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await page.goto(`${from}/robots.txt`);
    await page.evaluate(src => { const f = document.createElement('iframe'); f.src = src; document.body.append(f); }, `${base}/__/auth/iframe`);
    await wait(700);
    const f = page.frames().find(f => f !== page.mainFrame());
    return f ? await f.evaluate(() => document.body?.innerText || '').catch(() => '') : '';
  };
  assert(/AUTH PAGE/.test(await framed(base)), 'our own page could not frame it');
  assert(!/AUTH PAGE/.test(await framed(`http://127.0.0.1:${port}`)), 'another site could frame it');
});

// ── The service worker ───────────────────────────────────────────────────────
const GUARD = /\n[^\n]*startsWith\('\/__\/auth\/'\)[^\n]*\n/;
async function withWorker() {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(`${base}/robots.txt`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js');
    if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
  return page;
}
const cached = page => page.evaluate(async () => {
  const out = [];
  for (const n of await caches.keys()) for (const q of await (await caches.open(n)).keys()) out.push(new URL(q.url).pathname);
  return out;
});
const visitAuth = async (page, tag) => {
  await page.goto(`${base}/__/auth/handler?n=${tag}`);
  const top = await page.textContent('body');
  const js = await page.evaluate(() => fetch('/__/auth/iframe.js').then(r => r.text()));
  await wait(200);
  return { top, js };
};

test('sw.js never handles or keeps /__/auth/', async () => {
  oldWorker = false; hits = 0;
  const page = await withWorker();
  const one = await visitAuth(page, 1), two = await visitAuth(page, 2);
  assert(/AUTH PAGE/.test(one.top) && one.js !== two.js, 'an old copy was served');
  assert(!(await cached(page)).some(p => p.startsWith('/__/')), 'a sign-in page was kept');
  // The rest still works as before: a normal page is kept for offline use.
  await page.goto(`${base}/404.html`); await wait(300);
  assert((await cached(page)).includes('/404.html'), 'normal pages are no longer kept');
});

test('a visitor with the old sw.js signs in, and the new one clears what it kept', async () => {
  oldWorker = true;
  const page = await withWorker();
  const one = await visitAuth(page, 1), two = await visitAuth(page, 2);
  assert(/AUTH PAGE/.test(one.top) && /AUTH PAGE/.test(two.top), 'the old worker blocked the sign-in page');
  assert(one.js !== two.js, 'the old worker served an old script');
  assert((await cached(page)).some(p => p.startsWith('/__/')), 'the old worker kept nothing, so the next check proves nothing');
  oldWorker = false;                                  // the release
  await page.goto(`${base}/robots.txt`);
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  for (let i = 0; i < 40 && (await cached(page)).some(p => p.startsWith('/__/')); i++) await wait(100);
  assert(!(await cached(page)).some(p => p.startsWith('/__/')), 'the kept sign-in page is still there after the update');
});

// ── Run ──────────────────────────────────────────────────────────────────────
let extraHeaders = {}, oldWorker = false, hits = 0;
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p.startsWith('/__/auth/')) {
    const js = p.endsWith('.js');
    res.writeHead(200, { 'Content-Type': js ? 'text/javascript' : 'text/html', ...extraHeaders });
    return res.end(js ? `// ${++hits}` : 'AUTH PAGE');
  }
  if (p === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<body>ok</body>'); }
  if (p === '/sw.js') {
    let src = read('sw.js');
    if (oldWorker) {
      const was = src.replace(GUARD, '\n').replace(/courtdraw-v\d+/, 'courtdraw-v9');
      if (was === src || GUARD.test(was)) { res.writeHead(500); return res.end(); }
      src = was;
    }
    res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' }); return res.end(src);
  }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
port = server.address().port;
base = `http://localhost:${port}`;

let passed = 0, failed = 0;
for (const engine of ['chromium', 'webkit']) {
  try { browser = await pw[engine].launch(); }
  catch (e) {
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${tests.length} tests did NOT run`);
    continue;
  }
  for (const { name, fn } of tests) {
    try { await tried({ name, fn: () => { extraHeaders = {}; oldWorker = false; return fn(); } }, engine, browser); console.log(`  ✓ [${engine}] ${name}`); passed++; }
    catch (e) { console.log(`  ✗ [${engine}] ${name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    for (const c of browser.contexts()) await c.close();
  }
  await browser.close();
}
server.close();
console.log(`${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
