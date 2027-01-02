// A free sign-up must never open Stripe.
//
// Reproduced live on 24 Dec 2026: signed out, tap a trial button, close the
// paywall with X, create a free account on login.html, and Stripe opened. The
// chosen plan stayed in storage because nothing cleared it.
//
// These tests go from page to page the way a person does: real taps, typing and
// navigation, with an account that survives the page change. Only Firebase and
// our own server are replaced.
//
// Run: node tests/pending-checkout.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const wait = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json',
               '.svg':'image/svg+xml', '.png':'image/png' };

// The session and the account record live in localStorage, so they carry over
// from page to page as real ones do.
const AUTH = `
const user = () => { const u = JSON.parse(localStorage.getItem('__user') || 'null');
  return u && { ...u, providerData: [], getIdToken: async () => 'tok' }; };
const cbs = [];
const signIn = async (uid, isNew) => {
  await new Promise(r => setTimeout(r, Number(localStorage.getItem('__slow') || 60)));
  localStorage.setItem('__user', JSON.stringify({ uid, email: 'coach@example.com' }));
  cbs.forEach(cb => cb(user()));
  return { user: user(), isNew };
};
export const getAuth = () => ({ get currentUser() { return user(); }, authStateReady: async () => {} });
export const onAuthStateChanged = (a, cb) => { cbs.push(cb); setTimeout(() => cb(user()), 0); return () => {}; };
export const createUserWithEmailAndPassword = () => signIn('u1', true);
export const signInWithEmailAndPassword = () => signIn('u1', false);
export const signInWithPopup = () => window.__never ? new Promise(() => {}) : signIn('u1', true);
export const getAdditionalUserInfo = r => ({ isNewUser: r.isNew });
export const signOut = async () => localStorage.removeItem('__user');
export const setPersistence = async () => {}, sendPasswordResetEmail = async () => {}, updateProfile = async () => {};
export const browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;
const STORE = `
const read = k => JSON.parse(localStorage.getItem('__doc_' + k) || 'null');
export const getFirestore = () => ({}), collection = () => ({}), onSnapshot = () => () => {}, arrayUnion = () => ({});
export const doc = (db, col, id) => col + '/' + id;
export const getDoc = async k => { await new Promise(r => setTimeout(r, 60)); const d = read(k); return { exists: () => !!d, data: () => d || {} }; };
export const getDocs = async () => ({ forEach() {}, docs: [], empty: true });
export const setDoc = async (k, d, o) => localStorage.setItem('__doc_' + k, JSON.stringify(o && o.merge ? { ...read(k), ...d } : d));
export const deleteDoc = async () => {};
`;
const PRICE = { proMonthly: 'price_1TXcRlPJqd0y6tXmlReqKxZ5', proYearly: 'price_1TXcTWPJqd0y6tXmY0aJr80k',
                club: 'price_1TXcWHPJqd0y6tXmf0AclVdB' };

let browser, base;
async function visitor(o = {}) {
  const ctx = await browser.newContext({ viewport: o.desktop ? { width: 1280, height: 800 } : { width: 390, height: 844 },
    hasTouch: !o.desktop, serviceWorkers: 'block' });
  const checkouts = [], server = { how: null };   // how: what the server does instead of answering
  const js = (r, body) => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body });
  const json = (r, body) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  await ctx.route(u => u.origin !== base, r => r.abort());
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    js(r, u.includes('auth') ? AUTH : u.includes('firestore') ? STORE : 'export const initializeApp = () => ({});');
  });
  await ctx.route('**/api/**', r => {
    if (r.request().url().includes('create-checkout-session')) {
      checkouts.push(JSON.parse(r.request().postData() || '{}').priceId || '(no price)');
      if (server.how) return server.how(r);
      return json(r, { url: 'https://stripe.test/pay' });
    }
    return json(r, {});
  });
  await ctx.route('**/.netlify/functions/**', r => json(r, {}));
  await ctx.route('https://stripe.test/**', r => r.fulfill({ contentType: 'text/html', body: '<h1>STRIPE</h1>' }));
  await ctx.addInitScript(() => {
    if (localStorage.getItem('cd_welcomed')) return;
    localStorage.setItem('cd_welcomed', '1');
    localStorage.setItem('cd_visit_count', '3');
    localStorage.setItem('courtdraw_free_court', 'tennis_singles');
    localStorage.setItem('pwa_banner_dismissed', '1');
  });
  const page = await ctx.newPage();
  return { ctx, page, checkouts, server };
}
const app = async page => {
  await page.goto(`${base}/courtdraw-app.html`);
  await page.waitForFunction(() => typeof window.__signInWithGoogleInline === 'function');
};
/** Open the paywall and tap a trial button on it, as a signed-out visitor. */
async function pickPlan(page, label = 'proMonthly') {
  await page.evaluate(() => openPaywall('All 3 free saves used.', 'save_cap'));
  if (label !== 'club') await page.locator(`.pw-pick [value="${label}"]`).check();
  await page.locator(`#modal-paywall [onclick="${label === 'club' ? "startCheckout('club')" : 'startPicked()'}"]`).click();
  await page.locator('#paywall-signin').waitFor({ state: 'visible' });
}
const CLOSE = {
  'the X':        p => p.locator('#modal-paywall .modal-close').click(),
  // In the corner of the dimmed part, which starts below the cookie question.
  'a tap outside': async p => { const b = await p.locator('#modal-paywall').boundingBox(); await p.mouse.click(b.x + 8, b.y + 8); },
  'Escape':       p => p.evaluate(() => document.activeElement?.blur()).then(() => p.keyboard.press('Escape')),
};
const closed = page => page.locator('#modal-paywall').waitFor({ state: 'hidden' });
const headline = page => page.locator('.card-header p').innerText();

/** Make an account on login.html, by typing or with Google. */
async function signUp(page, how) {
  if (how === 'Google') return page.locator('#google-btn:not([disabled])').click();
  if (!await page.locator('#form-signup').isVisible()) await page.locator('#tab-signup').click();
  await page.fill('#signup-email', 'coach@example.com');
  await page.fill('#signup-password', 'a-long-password');
  await page.check('#terms-accepted');
  await page.locator('#signup-btn').click();
}
const signedUp = page => page.waitForURL(u => !u.pathname.includes('login.html'), { timeout: 8000 });
/** Nothing may open Stripe, on the page they land on or the next time they open the board. */
async function staysFree(page, checkouts) {
  await wait(1300);                       // a resumed checkout starts after 800 ms
  await app(page);
  await wait(1300);
  assert(!checkouts.length, `a checkout was started for ${checkouts}`);
  assert(!page.url().includes('stripe'), 'Stripe opened');
  assert(await page.evaluate(() => !!window.__currentUser), 'the account was not signed in, so this proves nothing');
}

for (const how of ['email', 'Google']) for (const way of Object.keys(CLOSE)) {
  test(`paywall closed with ${way}, then a free account by ${how}: Stripe never opens`, async () => {
    const { page, checkouts } = await visitor();
    await app(page);
    await pickPlan(page);
    await CLOSE[way](page);
    await closed(page);
    await page.goto(`${base}/login.html?mode=signup`);
    assert(/no credit card required/i.test(await headline(page)), 'the free wording should be here');
    await signUp(page, how);
    await signedUp(page);
    await staysFree(page, checkouts);
  });
}

test('leaving the paywall open and walking to login.html does not resume the plan', async () => {
  const { page, checkouts } = await visitor();
  await app(page); await pickPlan(page, 'club');
  await page.goto(`${base}/login.html`);
  await signUp(page, 'email'); await signedUp(page);
  await staysFree(page, checkouts);
});

test('a paywall opened in another tab does not turn a free sign-up into a checkout', async () => {
  const { ctx, page, checkouts } = await visitor();
  await page.goto(`${base}/login.html?mode=signup`);
  const other = await ctx.newPage();
  await app(other); await pickPlan(other);
  await signUp(page, 'email'); await signedUp(page);
  await wait(1300);
  assert(!checkouts.length, 'the other tab\'s plan was used');
  await other.close();
  await staysFree(page, checkouts);
});

test('joining a club is free too', async () => {
  const { page, checkouts } = await visitor();
  await app(page); await pickPlan(page);
  await page.goto(`${base}/join-club.html`);
  await wait(300);
  await page.evaluate(() => localStorage.setItem('__user', JSON.stringify({ uid: 'u1', email: 'coach@example.com' })));
  await staysFree(page, checkouts);
});

test('closing the paywall while the account is being made does not open Stripe', async () => {
  const { page, checkouts } = await visitor();
  await app(page); await pickPlan(page);
  await page.evaluate(() => localStorage.setItem('__slow', '1200'));
  await page.fill('#paywall-email', 'coach@example.com');
  await page.fill('#paywall-password', 'a-long-password');
  await page.locator('#paywall-email-btn').click();
  await wait(200);
  await CLOSE['the X'](page);
  await wait(3000);
  assert(await page.evaluate(() => !!window.__currentUser), 'the account was not made');
  await staysFree(page, checkouts);
});

// ── What must keep working ───────────────────────────────────────────────────
for (const how of ['email', 'Google']) for (const [asked, plan] of
  [['proMonthly', 'proMonthly'], ['proYearly', 'proYearly'], ['club', 'club'], ['pro', 'proMonthly']]) {
  test(`login.html?checkout=${asked} by ${how} opens the right checkout, and says a trial starts`, async () => {
    const { page, checkouts } = await visitor();
    await page.goto(`${base}/login.html?checkout=${asked}`);
    const said = await headline(page);
    assert(!/no credit card/i.test(said) && /€0 today\./.test(said) && /add a card/.test(said), `the page says: ${said}`);
    const date = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const [price, every] = { proMonthly: ['€6', 'month'], proYearly: ['€49', 'year'], club: ['€99', 'year'] }[plan];
    assert(said.includes(`Create an account or sign in, then add a card on the next page. €0 today. First payment: ${price} on ${date}, then every ${every}, unless you cancel before.`), `the price and the date of the first payment: ${said}`);
    await page.locator('#tab-signin').click(); await page.locator('#tab-signup').click();
    assert(!/no credit card/i.test(await headline(page)), 'switching tabs brought back "no credit card required"');
    await signUp(page, how);
    await page.waitForURL('https://stripe.test/**', { timeout: 10000 });
    assert(checkouts.length === 1 && checkouts[0] === PRICE[plan], `asked for ${checkouts}`);
  });
}

test('the Pro button on the homepage leads to a checkout that works', async () => {
  const { page, checkouts } = await visitor({ desktop: true });
  await page.goto(`${base}/index.html`);
  await page.click('#btn-pro-plan');
  await page.waitForURL(/login\.html\?checkout=proMonthly/);
  await signUp(page, 'email');
  await page.waitForURL('https://stripe.test/**', { timeout: 10000 });
  assert(checkouts[0] === PRICE.proMonthly, `asked for ${checkouts}`);
});

test('an unknown ?checkout= is a free sign-up, and says so', async () => {
  const { page, checkouts } = await visitor();
  await page.goto(`${base}/login.html?mode=signup&checkout=constructor`);
  assert(/no credit card required/i.test(await headline(page)), 'it should read as a free sign-up');
  await signUp(page, 'email'); await signedUp(page);
  await staysFree(page, checkouts);
});

for (const how of ['email', 'Google']) {
  test(`picking a plan on the paywall and signing up by ${how} still opens Stripe`, async () => {
    const { page, checkouts } = await visitor();
    await app(page);
    // Closed once first: changing their mind must not break the second try.
    await pickPlan(page, 'club'); await CLOSE['the X'](page); await closed(page);
    await pickPlan(page, 'proMonthly');
    if (how === 'Google') await page.locator('#paywall-google-btn:not([disabled])').click();
    else {
      await page.fill('#paywall-email', 'coach@example.com');
      await page.fill('#paywall-password', 'a-long-password');
      await page.locator('#paywall-email-btn').click();
    }
    await page.waitForURL('https://stripe.test/**', { timeout: 10000 });
    assert(checkouts.length === 1 && checkouts[0] === PRICE.proMonthly, `asked for ${checkouts}`);
  });
}

for (const [mins, opens] of [[29, true], [31, false], [null, false], [-5, false]]) {
  test(`a plan stored ${mins === null ? 'without a time' : mins < 0 ? 'in the future' : mins + ' minutes ago'} ${opens ? 'still opens' : 'is ignored'}`, async () => {
    const { page, checkouts } = await visitor();
    await page.goto(`${base}/robots.txt`);
    await page.evaluate(m => {
      localStorage.setItem('__user', JSON.stringify({ uid: 'u1', email: 'coach@example.com' }));
      localStorage.setItem('__doc_users/u1', JSON.stringify({ email: 'coach@example.com', plan: 'free', username: 'c' }));
      localStorage.setItem('courtdraw_pending_checkout', 'club');
      if (m !== null) localStorage.setItem('courtdraw_pending_checkout_at', String(Date.now() - m * 60000));
    }, mins);
    await page.goto(`${base}/courtdraw-app.html`);
    if (opens) { await page.waitForURL('https://stripe.test/**', { timeout: 8000 }); return; }
    await wait(2500);
    assert(!checkouts.length, 'an old plan opened Stripe');
    assert(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout')) === null, 'it was left in storage');
  });
}

test('taking 40 minutes over the sign-up form does not lose a real ?checkout= link', async () => {
  const { page, checkouts } = await visitor();
  await page.goto(`${base}/login.html?checkout=club`);
  await page.evaluate(() => localStorage.setItem('courtdraw_pending_checkout_at', String(Date.now() - 40 * 60000)));
  await signUp(page, 'email');
  await page.waitForURL('https://stripe.test/**', { timeout: 10000 });
  assert(checkouts[0] === PRICE.club, `asked for ${checkouts}`);
});

// ── The way to Stripe when something is slow, and the way back to the board ──
const account = page => page.addInitScript(() => {
  localStorage.setItem('__user', JSON.stringify({ uid: 'u1', email: 'coach@example.com' }));
  localStorage.setItem('__doc_users/u1', JSON.stringify({ email: 'coach@example.com', plan: 'free', username: 'c' }));
});
const toast = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.innerText : ''; });
const clicks = page => page.evaluate(() => (window.dataLayer || []).filter(e => e[1] === 'upgrade_cta_click').length);
const trial = page => page.evaluate(() => openPaywall('All 3 free saves used.', 'save_cap')).then(() => page.locator('.pw-pick [value="proMonthly"]').check()).then(() => page.locator('#modal-paywall [onclick="startPicked()"]').click());

for (const [what, how] of [['no answer', () => {}], ['an error', r => r.fulfill({ status: 500, body: '{}' })]]) {
  test(`checkout with ${what}: they are told, and Try again works`, async () => {
    const { page, checkouts, server } = await visitor();
    await account(page); await page.clock.install(); await app(page);
    await page.waitForFunction(() => window.__currentUser && window.__planState);
    server.how = how;
    await trial(page);
    if (what === 'no answer') {
      await page.clock.runFor(8000);
      assert(/opening checkout/i.test(await toast(page)), `while it waits: ${await toast(page)}`);
      await trial(page);                                    // impatient: still one request, and an answer
      assert(checkouts.length === 1 && /opening checkout/i.test(await toast(page)), `a second tap: ${checkouts.length}, ${await toast(page)}`);
      await page.clock.runFor(8000);
    } else await page.waitForFunction(() => /nothing was charged/i.test(document.getElementById('toast').innerText));
    assert(/did not open.*nothing was charged/is.test(await toast(page)), `they are told: ${await toast(page)}`);
    server.how = null;
    await page.click('#toast-cta-btn');
    await page.waitForURL('https://stripe.test/**', { timeout: 8000 });
    assert(checkouts.length === 2 && checkouts.every(c => c === PRICE.proMonthly), `asked for ${checkouts}`);
  });
}

test('an answer that comes after the time limit opens nothing', async () => {
  const { page, server } = await visitor();
  let late; server.how = r => { late = r; };
  await account(page); await page.clock.install(); await app(page);
  await page.waitForFunction(() => window.__currentUser && window.__planState);
  await trial(page); await page.waitForTimeout(200); await page.clock.runFor(16000);
  await late.fulfill({ contentType: 'application/json', body: JSON.stringify({ url: 'https://stripe.test/pay' }) }).catch(() => {});
  await wait(500);
  assert(!page.url().includes('stripe'), 'Stripe opened by itself');
});

test('one tap on an upgrade button is counted once, before the sign-in or after it', async () => {
  const { page, server } = await visitor();
  await app(page); server.how = () => {};
  await pickPlan(page);
  await page.fill('#paywall-email', 'coach@example.com'); await page.fill('#paywall-password', 'a-long-password');
  await page.locator('#paywall-email-btn').click();
  await page.waitForFunction(() => /opening checkout/i.test(document.getElementById('toast').innerText), null, { timeout: 8000 });
  assert(await clicks(page) === 1, `with an account made on the way: ${await clicks(page)}`);
  // From the homepage, which has no event of its own: once as well.
  const other = await visitor({ desktop: true }); other.server.how = () => {};
  await other.page.goto(`${base}/login.html?checkout=proMonthly`);
  await signUp(other.page, 'email'); await signedUp(other.page);
  await other.page.waitForFunction(() => /opening checkout/i.test(document.getElementById('toast')?.innerText || ''), null, { timeout: 8000 });
  assert(await clicks(other.page) === 1, `from the homepage: ${await clicks(other.page)}`);
});

for (const how of ['email', 'Google']) test(`the account button, then signing in by ${how}: back to the board, with the drawing`, async () => {
  const { page } = await visitor();
  await app(page);
  await page.evaluate(() => { state.objects.push({ type: 'arrow', nx1: .2, ny1: .2, nx2: .6, ny2: .5, color: '#ef4444', w: 3 }); saveCurrentPhase(); });
  await page.click('#btn-account');
  await page.waitForURL(/login\.html/);
  await signUp(page, how); await signedUp(page);
  assert(/^\/(app|courtdraw-app\.html)$/.test(new URL(page.url()).pathname), `they land on ${page.url()}`);
  await wait(1000);
  assert(await page.evaluate(() => state.objects.length) === 1, 'the drawing is not there');
});

// The plan stands in the address, so it is there again whatever the phone does with this page while Google's window is open.
for (const [way, google] of [
  ['Google answers', page => signUp(page, 'Google')],
  ['the phone throws the page away while Google is open', async page => { await page.evaluate(() => { window.__never = true; }); await page.locator('#google-btn:not([disabled])').click(); await page.evaluate(() => localStorage.setItem('__user', JSON.stringify({ uid: 'u1', email: 'coach@example.com' }))); await page.reload(); }],
  ['the page itself goes to Google and back', async page => { const here = page.url(); await page.goto('https://accounts.test/'); await page.goto(here, { waitUntil: 'commit' }); await page.evaluate(() => localStorage.setItem('__user', JSON.stringify({ uid: 'u1', email: 'coach@example.com' }))); await page.goto(here); }],
]) test(`a plan, the play they wanted and the way back survive: ${way}`, async () => {
  const play = '/app?play=basketball_pick_and_roll', { ctx, page, checkouts } = await visitor(), on = () => page.evaluate(() => [state.courtId, state.readyPlay?.id || state.readyPlay?.name].join());
  await ctx.route('https://accounts.test/**', r => r.fulfill({ contentType: 'text/html', body: '<h1>GOOGLE</h1>' }));
  await page.goto(`${base}/login.html?checkout=proYearly&next=${encodeURIComponent(play)}`); await page.locator('#google-btn:not([disabled])').waitFor();
  assert(await page.evaluate(() => document.getElementById('google-btn').getBoundingClientRect().top < document.querySelector('.tabs').getBoundingClientRect().top), 'Google is not first');
  const visited = []; page.on('framenavigated', f => visited.push(f.url().replace(base, ''))); await google(page);
  await page.waitForURL('https://stripe.test/**', { timeout: 10000 }); assert(visited.includes(play), `by way of ${visited}`); assert(checkouts.length === 1 && checkouts[0] === PRICE.proYearly, `asked for ${checkouts}`);
  await page.goto(`${base}/app`); await page.waitForFunction(() => document.querySelector('.player-token')); await wait(1300); assert((await on()).startsWith('basketball_half'), `after Stripe the board shows ${await on()}`); assert(checkouts.length === 1, 'a second checkout'); await ctx.close();
});
test('signing in from a shared play comes back to that play', async () => {
  const { page } = await visitor();
  const play = Buffer.from(encodeURIComponent(JSON.stringify({ courtId: 'padel', positions: 2, objects: [], tokens: [{ team: 'blue', label: 'A1', pct: [.5, .5] }] }))).toString('base64');
  await page.goto(`${base}/courtdraw-app.html#s=${play}`); await page.waitForFunction(() => document.querySelector('.player-token'));
  await page.evaluate(() => openAccountMenu());
  await page.waitForURL(/login\.html/);
  await signUp(page, 'email'); await signedUp(page); await wait(1000);
  const seen = () => page.evaluate(() => [state.courtId, document.body.classList.contains('share-view')].join());
  assert(await seen() === 'padel,true', await seen());
});

// ── Run ──────────────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/app') p = '/courtdraw-app.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
base = `http://127.0.0.1:${server.address().port}`;

let passed = 0, failed = 0;
for (const engine of ['chromium', 'webkit']) {
  try { browser = await pw[engine].launch(); }
  catch (e) {
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${tests.length} tests did NOT run`);
    continue;
  }
  // Independent visitors, so a few at a time.
  const queue = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let t; (t = queue.shift());) {
      try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
server.close();
console.log(`${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
