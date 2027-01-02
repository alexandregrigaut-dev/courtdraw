// Where people land after signing in: back on the CourtDraw page they came
// from, or in the app.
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
const { chromium } = loadPlaywright();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function same(actual, wanted, msg) {
  if (JSON.stringify(actual) !== JSON.stringify(wanted)) throw new Error(`${msg}: ${JSON.stringify(actual)} instead of ${JSON.stringify(wanted)}`);
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://localhost:${srv.address().port}`;
const HOST = BASE.slice('http://'.length);
const APP = '/courtdraw-app.html';
const browser = await chromium.launch();

const js = body => ({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body });
const USER = `{ uid: 'u1', email: 'coach@example.com', getIdToken: async () => 'token' }`;
const FIREBASE_AUTH = `
  export const getAuth = () => ({});
  export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(a.currentUser), 0); return () => {}; };
  export class GoogleAuthProvider {}
  export const signInWithPopup = async () => ({ user: ${USER} });
  export const getAdditionalUserInfo = () => ({ isNewUser: false });
  export const setPersistence = async () => {}, browserLocalPersistence = 1, browserSessionPersistence = 2;`;

/** Opens a page of ours, and returns it with a way to read where it ends up. */
async function visit(url, { signedIn = false } = {}) {
  const ctx = await browser.newContext();
  await ctx.route(u => u.origin !== BASE, r => r.request().isNavigationRequest()
    ? r.fulfill({ contentType: 'text/html', body: 'another site' }) : r.abort());
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => r.fulfill(js(r.request().url().includes('auth') ? FIREBASE_AUTH
    : `export const initializeApp = () => ({}), getFirestore = () => ({}), doc = () => ({}), getDoc = async () => ({ exists: () => false, data: () => ({}) });`)));
  await ctx.route('**/src/firebase.js', r => r.fulfill(js(`export const auth = { currentUser: ${signedIn ? USER : 'null'} }, db = {}, authReady = Promise.resolve();`)));
  await ctx.route('**/src/auth.js', r => r.fulfill(js(`export const loginUser = async () => ({ user: ${USER} }), registerUser = async () => (${USER}), ensureUserRecord = async () => ({ created: false }), sendWelcomeEmail = async () => {};`)));
  await ctx.route('**/api/**', r => r.fulfill({ contentType: 'application/json', body: '{"clubName":"Test Club"}' }));
  await ctx.route('**' + APP + '*', r => r.fulfill({ contentType: 'text/html', body: 'the app' }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(BASE + url);
  return { page, ctx, landed: async () => {
    await page.waitForURL(u => u.pathname !== '/login.html', { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(100);
    return page.url().replace(BASE, '');
  } };
}
const login = next => '/login.html?next=' + encodeURIComponent(next);

/** Several visits at a time: each one is a page of its own. */
async function each(values, fn) {
  const queue = [...values];
  await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await fn(queue.shift()); }));
}

test('an address of ours is kept as it is', async () => {
  await each([
    ['/courtdraw-app.html', APP],
    ['courtdraw-app.html', APP],
    ['/profile.html?u=coach', '/profile.html?u=coach'],
    ['/join-club.html?c=club_1&x=a%20b#top', '/join-club.html?c=club_1&x=a%20b#top'],
    [`${BASE}/join-club.html?c=club_1`, '/join-club.html?c=club_1'],
    [`/profile.html?u=https://example.com/`, '/profile.html?u=https://example.com/'],
  ], async ([next, wanted]) => {
    const v = await visit(login(next), { signedIn: true });
    same(await v.landed(), wanted, next);
    await v.ctx.close();
  });
});

test('any other address leads to the app', async () => {
  await each([
    'https://example.com/', 'http://example.com', 'HTTPS://EXAMPLE.COM/a', 'https:example.com',
    '//example.com', '///example.com', '/\\example.com', '\\\\example.com', '\\/example.com', '/\t/example.com', ' //example.com', '\n//example.com',
    `https://${HOST}@example.com/`, `https://${HOST}.example.com/`, `${BASE}.example.com/`, `https://${HOST}/profile.html`, 'http://localhost:1/',
    'javascript:document.title="ran"', 'JavaScript:document.title="ran"', ' javascript:document.title="ran"', 'java\nscript:document.title="ran"', `javascript://${HOST}/%0adocument.title="ran"`,
    'data:text/html,hello', `blob:${BASE}/1`, `filesystem:${BASE}/temporary/a`, 'file:///etc/hosts', 'about:blank', 'mailto:coach@example.com', 'http://', 'https://[',
  ], async (next) => {
    const v = await visit(login(next), { signedIn: true });
    same([await v.landed(), await v.page.title()], [APP, ''], next);
    await v.ctx.close();
  });
});

test('an address encoded twice stays on this site', async () => {
  await each(['%2F%2Fexample.com', 'https%3A%2F%2Fexample.com', '/%2Fexample.com', '/%5Cexample.com', 'javascript%3Adocument.title="ran"'], async (next) => {
    const v = await visit(login(next), { signedIn: true });
    await v.landed();
    same([new URL(v.page.url()).origin, await v.page.title() === 'ran'], [BASE, false], next);
    await v.ctx.close();
  });
});

test('email, a new account and Google all follow the same rule', async () => {
  const ways = {
    email: async (p) => { await p.fill('#signin-email', 'coach@example.com'); await p.fill('#signin-password', 'password1'); await p.click('#signin-btn'); },
    'new account': async (p) => { await p.click('#tab-signup'); await p.fill('#signup-email', 'coach@example.com'); await p.fill('#signup-password', 'password1'); await p.check('#terms-accepted'); await p.click('#signup-btn'); },
    Google: async (p) => { await p.click('#google-btn:not([disabled])'); },
  };
  await each(Object.entries(ways).flatMap(([name, go]) => [[name, go, '/profile.html?u=coach', '/profile.html?u=coach'], [name, go, 'https://example.com/', APP]]), async ([name, go, next, wanted]) => {
    const v = await visit(login(next));
    await go(v.page);
    same(await v.landed(), wanted, `${name}, ${next}`);
    await v.ctx.close();
  });
});

test('a club invitation comes back to the same invitation', async () => {
  const v = await visit('/join-club.html?c=club_1&from=team#code=ABC123');
  await v.page.click('#email-signin-link');
  await v.page.fill('#signin-email', 'coach@example.com');
  await v.page.fill('#signin-password', 'password1');
  await v.page.click('#signin-btn');
  same(await v.landed(), '/join-club.html?c=club_1&from=team', 'the invitation');
  await v.ctx.close();
});

test('without a return address, people go where they went before', async () => {
  const plain = await visit('/login.html', { signedIn: true });
  same(await plain.landed(), '/', 'no plan');
  await plain.ctx.close();
  const plan = await visit('/login.html?checkout=pro', { signedIn: true });
  same(await plan.landed(), APP, 'a plan is waiting');
  await plan.ctx.close();
});

let failed = 0;
for (const t of tests.filter(t => !process.argv[2] || t.name.includes(process.argv[2]))) {
  try { await t.fn(); console.log(`  ✓ ${t.name}`); }
  catch (e) { failed++; console.log(`  ✗ ${t.name}\n      ${e.message}`); }
}
await browser.close(); srv.close();
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
