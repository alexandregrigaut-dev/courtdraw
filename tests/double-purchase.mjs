// Tests that an existing subscriber cannot buy the same plan twice.
//
// #81 added email sign-up and sign-in inside the paywall, and on any success
// it called paywallResumeCheckout() without looking at the plan. A Pro or Club
// subscriber who signed in with email therefore got a second Stripe Checkout
// session for a plan they were already paying for. Google sign-in was not
// affected: it waits for __updatePro, which has always had the guard.
//
// No customer was ever double-charged — checked read-only against live Stripe
// on 24 Dec 2026: 42 subscriptions, and no account has ever held two at once
// or two different price IDs. Nothing prevented it, though.
//
// Run: node tests/double-purchase.mjs

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

function loadChromium() {
  const require = createRequire(import.meta.url);
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id).chromium; } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const chromium = loadChromium();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
               '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png',
               '.webmanifest':'application/manifest+json', '.ico':'image/x-icon' };

// users/{uid} as Firestore would hand it back, for each kind of account.
const ACCOUNTS = {
  free:       { plan: 'free', username: 'coach_free' },
  pro:        { plan: 'pro',  username: 'coach_pro',  stripeCustomerId: 'cus_pro' },
  club:       { plan: 'club', username: 'coach_club', stripeCustomerId: 'cus_club', clubId: 'c1' },
  // An invited coach: Club access through someone else's club, plan 'free',
  // no subscription of their own. Must never be asked to pay.
  clubMember: { plan: 'free', username: 'coach_inv', clubMember: true, clubId: 'c1' },
  pastDue:    { plan: 'pro',  username: 'coach_pd',  stripeCustomerId: 'cus_pd' },
};

const AUTH_STUB = `
export function getAuth(){ return { currentUser:null, authStateReady(){ return Promise.resolve(); } }; }
export function onAuthStateChanged(a, cb){ globalThis.__probe.authCb = cb; setTimeout(()=>cb(null),0); return ()=>{}; }
export function signInWithPopup(){
  console.log('ORDER:googlePopup');
  const u = globalThis.__probe.mkUser();
  globalThis.__probe.fireAuth(u);
  return Promise.resolve({ user: u, _tokenResponse:{} });
}
export function getAdditionalUserInfo(){ return { isNewUser: globalThis.__probe.isNewUser === true }; }
export function GoogleAuthProvider(){}
export function signOut(){ return Promise.resolve(); }
export function setPersistence(){ return Promise.resolve(); }
export const browserLocalPersistence = {}, browserSessionPersistence = {};
export function createUserWithEmailAndPassword(){
  console.log('ORDER:createUser');
  const u = globalThis.__probe.mkUser();
  globalThis.__probe.fireAuth(u);
  return Promise.resolve({ user: u });
}
export function signInWithEmailAndPassword(){
  console.log('ORDER:signInEmail');
  const u = globalThis.__probe.mkUser();
  globalThis.__probe.fireAuth(u);
  return Promise.resolve({ user: u });
}
export function sendPasswordResetEmail(){ return Promise.resolve(); }
`;
const FS_STUB = `
export function getFirestore(){ return {}; }
export function doc(db, col, id){ return { col, id }; }
export function collection(){ return {}; }
export async function getDoc(ref){
  if (globalThis.__probe.firestoreDown) throw new Error('firestore unavailable');
  await new Promise(r => setTimeout(r, globalThis.__probe.readDelay));
  const d = ref && ref.col === 'users' ? globalThis.__probe.account : {};
  return { exists: () => !!d, data: () => d || {} };
}
export async function getDocs(){ return { forEach(){}, docs:[], empty:true }; }
export async function setDoc(){} export async function deleteDoc(){}
export const arrayUnion = ()=>({});
`;

let server, base, browser;

async function open(kind, opts = {}) {
  const ctx = await browser.newContext();
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    r.fulfill({ status:200, contentType:'text/javascript',
      body: u.includes('firebase-auth') ? AUTH_STUB
          : u.includes('firebase-firestore') ? FS_STUB
          : 'export function initializeApp(){ return {}; }' });
  });
  for (const g of ['**://www.googletagmanager.com/**','**://connect.facebook.net/**','**://fonts.bunny.net/**'])
    await ctx.route(g, r => r.fulfill({ status:200, contentType:'text/javascript', body:'' }));
  await ctx.route('**/.netlify/functions/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  // Catch-all first: Playwright prefers the handler registered last.
  await ctx.route('**/api/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  await ctx.route('**/api/create-checkout-session', r => {
    console.log('ROUTE:checkout-session');
    r.fulfill({ status:200, contentType:'application/json', body: JSON.stringify({ url:'https://stripe.test/pay' }) });
  });
  await ctx.route('**://stripe.test/**', r => r.abort());

  const page = await ctx.newPage();
  page.__order = []; page.__errs = []; page.__ga = [];
  page.on('console', m => {
    const t = m.text();
    if (t.startsWith('ORDER:')) page.__order.push(t.slice(6));
    else if (t.startsWith('GA:')) { try { page.__ga.push(JSON.parse(t.slice(3))); } catch {} }
  });
  page.on('pageerror', e => page.__errs.push(String(e).slice(0, 160)));
  page.on('request', r => { if (r.url().includes('create-checkout-session')) page.__order.push('checkout'); });

  await page.addInitScript(([acct, o]) => {
    globalThis.__probe = {
      account: acct, authCb: null, isNewUser: false,
      readDelay: o.readDelay || 150,
      firestoreDown: !!o.firestoreDown,
      mkUser: () => ({ uid: 'u-test', email: 'coach@example.com', displayName: null,
                       getIdToken: async () => 'tok' }),
      fireAuth: (u) => { if (globalThis.__probe.authCb) { try { globalThis.__probe.authCb(u); } catch {} } },
    };
    const dl = [];
    dl.push = function (...a) {
      for (const x of a) { const e = [...x]; if (e[0] === 'event') console.log('GA:' + JSON.stringify({ name: e[1], params: e[2] || {} })); }
      return Array.prototype.push.apply(this, a);
    };
    globalThis.dataLayer = dl;
  }, [ACCOUNTS[kind] || ACCOUNTS.free, opts]);

  await page.goto(`${base}/courtdraw-app.html`, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  return { ctx, page };
}

async function pickPlan(page, plan = 'proYearly') {
  await page.evaluate(p => startCheckout(p, 'test'), plan);
  await page.waitForTimeout(200);
}
async function signInByEmail(page) {
  await page.evaluate(() => {
    paywallSetMode('signin');
    document.getElementById('paywall-email').value = 'coach@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(1600);
}
async function signInByGoogle(page) {
  await page.evaluate(() => paywallGoogleSignIn());
  await page.waitForTimeout(1600);
}
const reachedCheckout = (page) => page.__order.includes('checkout');
const bodyText = (page) => page.evaluate(() => document.body.innerText);

// ── Item 3: every plan, by both methods ────────────────────────────────────

for (const method of ['email', 'google']) {
  const signIn = method === 'email' ? signInByEmail : signInByGoogle;

  test(`${method}: a free account reaches checkout`, async () => {
    const { ctx, page } = await open('free');
    await pickPlan(page);
    await signIn(page);
    assert(reachedCheckout(page),
      `a free account must still be able to buy: ${page.__order.join(' → ')}`);
    assert(!page.__errs.length, `page errors: ${page.__errs.join(' | ')}`);
    await ctx.close();
  });

  test(`${method}: an existing Pro is not sold Pro again`, async () => {
    const { ctx, page } = await open('pro');
    await pickPlan(page, 'proYearly');
    await signIn(page);
    assert(!reachedCheckout(page),
      `an existing subscriber must not reach checkout: ${page.__order.join(' → ')}`);
    const txt = await bodyText(page);
    assert(/already on CourtDraw Pro/i.test(txt), `they must be told why: ${txt.slice(0, 200)}`);
    assert(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout')) === null,
      'and the pending plan must be cleared so nothing resumes it later');
    await ctx.close();
  });

  test(`${method}: a Club account is not sold Pro`, async () => {
    const { ctx, page } = await open('club');
    await pickPlan(page, 'proMonthly');
    await signIn(page);
    assert(!reachedCheckout(page),
      `Club already includes Pro: ${page.__order.join(' → ')}`);
    await ctx.close();
  });

  test(`${method}: a Club account is not sold Club again`, async () => {
    const { ctx, page } = await open('club');
    await pickPlan(page, 'club');
    await signIn(page);
    assert(!reachedCheckout(page), `same plan, no sale: ${page.__order.join(' → ')}`);
    await ctx.close();
  });

  test(`${method}: an invited club member is never asked to pay`, async () => {
    // plan 'free' but clubMember:true — Club access through their club, with
    // no subscription of their own. Reading only `plan` would send them to pay.
    const { ctx, page } = await open('clubMember');
    await pickPlan(page, 'club');
    await signIn(page);
    assert(!reachedCheckout(page),
      `an invited member must not be charged: ${page.__order.join(' → ')}`);
    await ctx.close();
  });

  test(`${method}: a Pro upgrading to Club is still allowed through`, async () => {
    const { ctx, page } = await open('pro');
    await pickPlan(page, 'club');
    await signIn(page);
    assert(reachedCheckout(page),
      `Pro → Club is the upgrade and must work: ${page.__order.join(' → ')}`);
    await ctx.close();
  });
}

// ── The plan must be known before anything can charge ──────────────────────

test('a plan that cannot be read does not start checkout', async () => {
  const { ctx, page } = await open('pro', { firestoreDown: true });
  await pickPlan(page);
  await signInByEmail(page);
  assert(!reachedCheckout(page),
    `an unreadable plan must not be treated as free: ${page.__order.join(' → ')}`);
  const err = await page.evaluate(() => document.getElementById('paywall-signin-error').textContent);
  assert(/could not be checked/i.test(err), `they need a reason: ${err}`);
  const label = await page.evaluate(() => document.getElementById('paywall-email-btn').textContent.trim());
  assert(label === 'Try again', `and a retry, got "${label}"`);
  assert(page.__ga.some(e => e.name === 'signin_error' && e.params.error === 'plan_unknown'),
    'and it should be reported');
  await ctx.close();
});

test('the retry re-checks the plan instead of signing in again', async () => {
  // The retry button belongs to the sign-in form. Left alone it would call
  // createUser/signIn a second time and land on "You already have an account".
  const { ctx, page } = await open('pro', { firestoreDown: true });
  await pickPlan(page);
  await signInByEmail(page);
  const before = page.__order.filter(o => o === 'signInEmail' || o === 'createUser').length;
  await page.evaluate(() => paywallEmailSubmit());
  await page.waitForTimeout(900);
  const after = page.__order.filter(o => o === 'signInEmail' || o === 'createUser').length;
  assert(after === before, `the retry must not sign in again: ${page.__order.join(' → ')}`);
  await ctx.close();
});

test('a slow plan read is waited for, not raced past', async () => {
  // The read is slower than the sign-in here, which is the ordering that
  // produced the bug: checkout started while the plan was still unknown.
  const { ctx, page } = await open('pro', { readDelay: 900 });
  await pickPlan(page);
  await signInByEmail(page);
  assert(!reachedCheckout(page),
    `the answer must be waited for: ${page.__order.join(' → ')}`);
  await ctx.close();
});

test('an existing subscriber is not told checkout failed', async () => {
  // Google arms a 9s watchdog and waits for __updatePro to start checkout.
  // When the guard refuses, nothing starts — and the watchdog used to then
  // claim checkout had failed, which is alarming and untrue.
  const { ctx, page } = await open('pro');
  await pickPlan(page, 'proYearly');
  await signInByGoogle(page);
  await page.waitForTimeout(9500);
  const err = await page.evaluate(() => {
    const e = document.getElementById('paywall-signin-error');
    return e && !e.hidden ? e.textContent : '';
  });
  assert(!/did not open/i.test(err), `no false alarm, got: ${err}`);
  assert(!reachedCheckout(page), 'and still no checkout');
  await ctx.close();
});

// ── The rule itself ────────────────────────────────────────────────────────

test('the decision rule is the same one for both paths', async () => {
  const { ctx, page } = await open('free');
  const r = await page.evaluate(() => {
    const d = (s, p) => checkoutDecisionFor(s, p);
    return {
      freePro:      d({ isPro:false, isClub:false }, 'proYearly'),
      freeClub:     d({ isPro:false, isClub:false }, 'club'),
      proPro:       d({ isPro:true,  isClub:false }, 'proMonthly'),
      proClub:      d({ isPro:true,  isClub:false }, 'club'),
      clubPro:      d({ isPro:true,  isClub:true  }, 'proYearly'),
      clubClub:     d({ isPro:true,  isClub:true  }, 'club'),
      memberClub:   d({ isPro:false, isClub:true  }, 'club'),
      unknownNull:  d(null, 'club'),
      unknownError: d({ error:true }, 'club'),
    };
  });
  assert(r.freePro === 'allow' && r.freeClub === 'allow', 'free buys anything');
  assert(r.proPro === 'already', 'Pro does not buy Pro twice');
  assert(r.proClub === 'allow', 'Pro upgrades to Club');
  assert(r.clubPro === 'already' && r.clubClub === 'already', 'Club already has everything');
  assert(r.memberClub === 'already', 'an invited member already has Club');
  assert(r.unknownNull === 'unknown' && r.unknownError === 'unknown',
    'not knowing is never treated as free');
  await ctx.close();
});

// ── The server-side refusal ────────────────────────────────────────────────

test('the server refusal is explained, not reduced to "try again"', async () => {
  const ctx = await browser.newContext();
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    r.fulfill({ status:200, contentType:'text/javascript',
      body: u.includes('firebase-auth') ? AUTH_STUB
          : u.includes('firebase-firestore') ? FS_STUB
          : 'export function initializeApp(){ return {}; }' });
  });
  for (const g of ['**://www.googletagmanager.com/**','**://connect.facebook.net/**','**://fonts.bunny.net/**'])
    await ctx.route(g, r => r.fulfill({ status:200, contentType:'text/javascript', body:'' }));
  await ctx.route('**/.netlify/functions/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  await ctx.route('**/api/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  await ctx.route('**/api/create-checkout-session', r => r.fulfill({
    status: 409, contentType: 'application/json',
    body: JSON.stringify({ error: 'already_subscribed', plan: 'pro', status: 'active' }),
  }));
  const page = await ctx.newPage();
  page.__ga = [];
  page.on('console', m => { const t = m.text();
    if (t.startsWith('GA:')) { try { page.__ga.push(JSON.parse(t.slice(3))); } catch {} } });
  await page.addInitScript(() => {
    const dl = [];
    dl.push = function (...a) {
      for (const x of a) { const e = [...x]; if (e[0] === 'event') console.log('GA:' + JSON.stringify({ name: e[1], params: e[2] || {} })); }
      return Array.prototype.push.apply(this, a);
    };
    globalThis.dataLayer = dl;
  });
  await page.goto(`${base}/courtdraw-app.html`, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    window.__currentUser = { uid:'u-test', getIdToken: async () => 'tok' };
    return startCheckout('proYearly', 'test');
  });
  await page.waitForTimeout(900);
  const txt = await page.evaluate(() => document.body.innerText);
  assert(/already on CourtDraw Pro/i.test(txt), `the reason must reach them: ${txt.slice(0, 200)}`);
  assert(page.__ga.some(e => e.name === 'checkout_refused' && e.params.reason === 'already_subscribed'),
    'and be reported');
  assert(page.url().includes('courtdraw-app.html'), 'and they stay on their board');
  await ctx.close();
});

test('a past-due subscriber is sent to billing, not sold a second plan', async () => {
  const ctx = await browser.newContext();
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    r.fulfill({ status:200, contentType:'text/javascript',
      body: u.includes('firebase-auth') ? AUTH_STUB
          : u.includes('firebase-firestore') ? FS_STUB
          : 'export function initializeApp(){ return {}; }' });
  });
  for (const g of ['**://www.googletagmanager.com/**','**://connect.facebook.net/**','**://fonts.bunny.net/**'])
    await ctx.route(g, r => r.fulfill({ status:200, contentType:'text/javascript', body:'' }));
  await ctx.route('**/.netlify/functions/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  await ctx.route('**/api/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  await ctx.route('**/api/create-checkout-session', r => r.fulfill({
    status: 409, contentType: 'application/json',
    body: JSON.stringify({ error: 'subscription_past_due', plan: 'pro', status: 'past_due' }),
  }));
  let portal = false;
  await ctx.route('**/api/create-portal-session', r => { portal = true; r.fulfill({ status:200, contentType:'application/json', body: JSON.stringify({ url:'https://stripe.test/portal' }) }); });
  await ctx.route('**://stripe.test/**', r => r.abort());
  const page = await ctx.newPage();
  await page.addInitScript(() => { globalThis.dataLayer = []; });
  await page.goto(`${base}/courtdraw-app.html`, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    window.__currentUser = { uid:'u-test', getIdToken: async () => 'tok' };
    return startCheckout('proYearly', 'test');
  });
  await page.waitForTimeout(600);
  const txt = await page.evaluate(() => document.body.innerText);
  assert(/new payment method/i.test(txt), `the real problem is the card: ${txt.slice(0, 200)}`);
  await page.waitForTimeout(2200);
  assert(portal, 'and the billing portal is where that gets fixed');
  await ctx.close();
});

test('what a customer holds is read from live subscriptions only', async () => {
  const { highestLivePlan } = await import('../netlify/functions/_subscription-state.js');
  const M = { p_pro_m: 'pro', p_pro_y: 'pro', p_club: 'club' };
  const sub = (status, price) => ({ status, items: { data: [{ price: { id: price } }] } });

  assert(highestLivePlan([], M) === null, 'no subscriptions, nothing held');
  assert(highestLivePlan(null, M) === null, 'and nothing to crash on');

  for (const live of ['active', 'trialing', 'past_due']) {
    const held = highestLivePlan([sub(live, 'p_pro_m')], M);
    assert(held && held.plan === 'pro' && held.status === live,
      `${live} is a subscription they hold, got ${JSON.stringify(held)}`);
  }
  for (const dead of ['canceled', 'incomplete_expired', 'unpaid', 'paused']) {
    assert(highestLivePlan([sub(dead, 'p_pro_m')], M) === null,
      `${dead} grants nothing, so they can buy again`);
  }

  // The highest wins, whatever order Stripe returns them in.
  const both = highestLivePlan([sub('active', 'p_pro_m'), sub('active', 'p_club')], M);
  assert(both.plan === 'club', `club outranks pro, got ${both.plan}`);
  const reversed = highestLivePlan([sub('active', 'p_club'), sub('active', 'p_pro_m')], M);
  assert(reversed.plan === 'club', 'order must not matter');

  // An unrecognised price must never read as access, or one stale test price
  // would block a real customer from paying.
  assert(highestLivePlan([sub('active', 'price_unknown')], M) === null,
    'an unknown price grants nothing');
  assert(highestLivePlan([{ status: 'active' }], M) === null, 'nor does a subscription with no items');
  assert(highestLivePlan([{ status: 'active', items: { data: [{}] } }], M) === null,
    'nor one with an item carrying no price');
  for (const key of ['constructor', '__proto__', 'toString']) {
    assert(highestLivePlan([sub('active', key)], M) === null,
      `${key} is not a price id`);
  }
});

test('same plan or higher is covered; Pro to Club is not', async () => {
  const { coversRequested } = await import('../netlify/functions/_subscription-state.js');
  assert(coversRequested('pro', 'pro'), 'Pro already has Pro');
  assert(coversRequested('club', 'pro'), 'Club includes Pro');
  assert(coversRequested('club', 'club'), 'Club already has Club');
  // The one that must stay open, or nobody can ever upgrade.
  assert(!coversRequested('pro', 'club'), 'Pro to Club is the upgrade');
  assert(!coversRequested('free', 'pro') && !coversRequested('free', 'club'), 'free holds nothing');
  for (const junk of [null, undefined, '', 'enterprise', 'PRO', 0, {}, 'constructor', '__proto__']) {
    assert(!coversRequested(junk, 'pro'), `${JSON.stringify(junk)} is not a held plan`);
    assert(!coversRequested('club', junk), `${JSON.stringify(junk)} is not a requested plan`);
  }
});

// ── Run ────────────────────────────────────────────────────────────────────
server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404); return res.end('nf');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(8903, r));
base = 'http://127.0.0.1:8903';
browser = await chromium.launch();

let passed = 0, failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${e.message}`); failed++; }
}
await browser.close();
server.close();
console.log(`${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
