// Tests for signing in and signing up inside the paywall (courtdraw-app.html),
// and for the trial copy on login.html.
//
// Between 9 and 23 December, 35 users clicked a plan and 7 reached Stripe —
// on mobile, 19 and 2. The causes were that choosing email left the page (and
// the drawing, which lives only in memory, with it), that /login.html opened
// on Sign in for people who had no account, and that Google's popup cannot
// open at all inside the Facebook and Instagram webviews, where the failure
// path navigated away and offered the same popup again.
//
// These run the real pages in Chromium with the Firebase SDK and GA4 stubbed,
// because this container cannot reach either CDN. What that does NOT cover:
// real WebKit, a real in-app webview, a real blocked popup, real Google OAuth.
// The device rows below are user-agent strings on Chromium — they exercise our
// branching, not Safari's behaviour. A real-device pass is still required.
//
// Run: node tests/paywall-signin.mjs

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Installed globally, not as a project dep — same lookup as tests/smoke.mjs.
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

const UA = {
  desktop:   null,
  iphone:    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  android:   'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  facebook:  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0.0.38.108]',
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 320.0.2.19.103',
};

// Enough of the modular SDK for the pages to boot and the signed-out path to
// run. Behaviour is driven per-test through globalThis.__probe.
const AUTH_STUB = `
export function getAuth(){ return { currentUser:null, authStateReady(){ return Promise.resolve(); } }; }
export function onAuthStateChanged(a, cb){
  globalThis.__probe.authCbs.push(cb);
  setTimeout(()=>cb(null),0);
  return ()=>{};
}
export function signInWithPopup(){
  console.log('ORDER:signInWithPopup');
  const m = globalThis.__probe.popupMode;
  if (m === 'blocked') return Promise.reject({ code:'auth/popup-blocked' });
  if (m === 'closed')  return Promise.reject({ code:'auth/popup-closed-by-user' });
  return Promise.resolve({ user: globalThis.__probe.mkUser('u-google'), _tokenResponse:{} });
}
export function getAdditionalUserInfo(){ return { isNewUser: globalThis.__probe.isNewUser !== false }; }
export function GoogleAuthProvider(){}
export function signOut(){ return Promise.resolve(); }
export function setPersistence(){ return Promise.resolve(); }
export const browserLocalPersistence = {}, browserSessionPersistence = {};
export function createUserWithEmailAndPassword(a, email){
  console.log('ORDER:createUser');
  const e = globalThis.__probe.createError;
  if (e) return Promise.reject({ code: e });
  const user = globalThis.__probe.mkUser('u-new');
  // Firebase signs the new account in immediately, before the caller has
  // written users/{uid}. This is the starting gun for the whole race.
  globalThis.__probe.fireAuth(user);
  return Promise.resolve({ user });
}
export function signInWithEmailAndPassword(){
  console.log('ORDER:signInEmail');
  const e = globalThis.__probe.signinError;
  if (e) return Promise.reject({ code: e });
  const user = globalThis.__probe.mkUser('u-ret');
  globalThis.__probe.fireAuth(user);   // as Firebase does, before resolving
  return Promise.resolve({ user });
}
export function sendPasswordResetEmail(){ return Promise.resolve(); }
`;
const APP_STUB = `export function initializeApp(){ return {}; }`;
const FS_STUB = `
export function getFirestore(){ return {}; }
export function doc(db, col, id){ return { col, id }; }
export function collection(){ return {}; }
export async function getDoc(ref){
  // Deliberately not instant: this is a network read, and the gap between the
  // auth callback firing and this resolving is where __currentUser is still
  // null while the sign-up sequence is already finishing.
  await new Promise(r => setTimeout(r, globalThis.__probe.getDocDelay));
  const d = globalThis.__probe.read(ref);
  return { exists: () => !!d, data: () => d || {} };
}
export async function getDocs(){ return { forEach(){}, docs:[], empty:true }; }
export async function setDoc(ref, data, opts){
  console.log('ORDER:setDoc:users' + (opts && opts.merge ? ':merge' : ':overwrite'));
  globalThis.__probe.write(ref, data, !!(opts && opts.merge));
}
export async function deleteDoc(){}
export const arrayUnion = ()=>({});
`;

let server, base, browser;

async function open(uaKey = 'desktop', init = {}) {
  const ctx = await browser.newContext(UA[uaKey] ? { userAgent: UA[uaKey] } : {});
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    r.fulfill({ status:200, contentType:'text/javascript',
      body: u.includes('firebase-auth') ? AUTH_STUB : u.includes('firebase-firestore') ? FS_STUB : APP_STUB });
  });
  for (const g of ['**://www.googletagmanager.com/**','**://connect.facebook.net/**','**://fonts.bunny.net/**'])
    await ctx.route(g, r => r.fulfill({ status:200, contentType:'text/javascript', body:'' }));
  // Record the order of the calls that item 4 is about.
  await ctx.route('**/.netlify/functions/set-username', r => {
    r.fulfill({ status:200, contentType:'application/json', body:'{}' });
  });
  await ctx.route('**/api/create-checkout-session', r =>
    r.fulfill({ status:200, contentType:'application/json', body: JSON.stringify({ url:'https://stripe.test/pay' }) }));
  // A successful checkout sets window.location to Stripe. Letting that happen
  // would tear down the page and with it everything these tests recorded, so
  // the hand-off is blocked at the last moment: reaching it is what we assert,
  // and Stripe's own page is not ours to test.
  await ctx.route('**://stripe.test/**', r => r.abort());
  await ctx.route('**/api/send-email', r => r.fulfill({ status:200, body:'{}' }));
  await ctx.route('**/api/send-reset-email', r => r.fulfill({ status:200, body:'{}' }));

  const page = await ctx.newPage();
  page.__order = [];
  page.__ga = [];
  page.__docs = [];
  page.__errs = [];
  page.on('console', m => {
    const t = m.text();
    if (t.startsWith('ORDER:')) page.__order.push(t.slice(6));
    else if (t.startsWith('GA:')) { try { page.__ga.push(JSON.parse(t.slice(3))); } catch {} }
    else if (t.startsWith('DOC:')) { try { page.__docs.push(JSON.parse(t.slice(4))); } catch {} }
  });
  page.on('pageerror', e => page.__errs.push(String(e).slice(0, 160)));
  await page.addInitScript(([cfg]) => {
    const store = {};                      // "col/id" -> document
    globalThis.__probe = Object.assign({
      popupMode: 'ok', createError: null, signinError: null, isNewUser: true,
      getDocDelay: 180,              // Firestore reads are not instant.
      authCbs: [], store,
      mkUser: (uid) => ({ uid, email: 'x@example.com', displayName: null,
                          getIdToken: async () => 'tok' }),
      key: (ref) => ref && ref.col ? ref.col + '/' + ref.id : 'unknown',
      read: (ref) => store[globalThis.__probe.key(ref)] || null,
      write: (ref, data, merge) => {
        const k = globalThis.__probe.key(ref);
        store[k] = merge ? Object.assign({}, store[k], data) : Object.assign({}, data);
        console.log('DOC:' + JSON.stringify({ k, doc: store[k] }));
      },
      fireAuth: (user) => { for (const cb of globalThis.__probe.authCbs) { try { cb(user); } catch {} } },
    }, cfg);
    // The page defines its own gtag, which pushes into dataLayer. Intercepting
    // push (rather than gtag) means the real page code is what is observed, and
    // the console carries it out to Node where a navigation cannot erase it.
    const dl = [];
    dl.push = function (...args) {
      for (const a of args) {
        const e = [...a];
        if (e[0] === 'event') console.log('GA:' + JSON.stringify({ name: e[1], params: e[2] || {} }));
      }
      return Array.prototype.push.apply(this, args);
    };
    globalThis.dataLayer = dl;
    const of_ = window.fetch;
    window.fetch = (u, o) => {
      const s = String(u);
      if (s.includes('set-username')) {
        console.log('ORDER:set-username');
        // The real function writes users/{uid}.username through the Admin SDK.
        // Modelled here, and deliberately slow, so anything that fails to wait
        // for it can be seen overtaking it.
        return new Promise((resolve) => setTimeout(() => {
          const k = Object.keys(globalThis.__probe.store).find(x => x.startsWith('users/')) || 'users/u-new';
          globalThis.__probe.store[k] = Object.assign({}, globalThis.__probe.store[k],
            { username: 'coach_generated' });
          console.log('DOC:' + JSON.stringify({ k, doc: globalThis.__probe.store[k] }));
          console.log('ORDER:username-written');
          resolve(new Response('{}', { status: 200 }));
        }, 60));
      }
      if (s.includes('create-checkout-session')) console.log('ORDER:checkout');
      if (s.includes('send-email')) console.log('ORDER:welcome-email');
      return of_(u, o);
    };
  }, [init]);
  return { ctx, page };
}

async function openPanel(page, plan = 'proYearly') {
  await page.goto(`${base}/courtdraw-app.html`, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await page.evaluate(p => startCheckout(p, 'test'), plan);
  await page.waitForTimeout(250);
}
// GA4 events as the page emitted them, collected in Node.
const gaAll = async (page) => page.__ga;
const ga = async (page, name) => page.__ga.filter(e => e.name === name).map(e => e.params);
const order = async (page) => page.__order;

// ── Item 2: modes, and the address that already has an account ──────────────

test('the panel opens on Create account, with email and Google both offered', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  const r = await page.evaluate(() => ({
    shown: !document.getElementById('paywall-signin').hidden,
    btn: document.getElementById('paywall-email-btn').textContent.trim(),
    hasEmail: !!document.getElementById('paywall-email'),
    hasGoogle: !document.getElementById('paywall-google-btn').hidden,
    toggle: document.getElementById('paywall-mode-toggle').textContent,
    resetHidden: document.getElementById('paywall-reset-row').hidden,
    legal: document.querySelector('.pw-signin-legal a')?.getAttribute('href'),
  }));
  assert(r.shown, 'the panel should be shown');
  assert(r.btn === 'Create account', `expected Create account, got ${r.btn}`);
  assert(r.hasEmail && r.hasGoogle, 'both methods must be offered');
  assert(/Sign in/.test(r.toggle), 'there must be a switch to sign in');
  assert(r.resetHidden, 'password reset belongs on the sign-in mode');
  assert(r.legal === '/terms.html', `terms must be linked, got ${r.legal}`);
  assert(!page.__errs.length, `page errors: ${page.__errs.join(' | ')}`);
  await ctx.close();
});

test('it gives the trial terms of the chosen plan, and its headline names the card', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page, 'club');
  const sub = await page.evaluate(() => document.getElementById('paywall-signin-sub').textContent);
  assert(/€0 today/.test(sub) && /€99 every year/.test(sub) && /unless you cancel before/.test(sub), `trial terms must be stated: ${sub}`);
  assert(/then your card/.test(await page.locator('.pw-signin-title').textContent()), 'the card');
  await ctx.close();
});

// The day a trial started now is first paid for. It is worked out here from the
// number of days the server gives Stripe.
const SERVER = fs.readFileSync(path.join(ROOT, 'netlify/functions/create-checkout-session.js'), 'utf8');
const firstPayment = (plan) => new Date(Date.now() + 86400000 * SERVER.match(new RegExp(`const ${plan === 'club' ? 'CLUB' : 'PRO'}_TRIAL_DAYS\\s*= (\\d+)`))[1])
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const TERMS = `€0 today. The trial starts with a card. Cancel before ${firstPayment('proMonthly')} and you pay nothing: account menu, Manage billing. What you saved stays in your account. The payment page shows the price in your currency.`;
const PAID = { proMonthly: '€6 every month', proYearly: '€49 every year', club: '€99 every year' };

for (const [how, openIt] of [['the paywall', () => openPaywall('', 'test')], ['a locked court', () => openCourtPaywall('Tennis')]]) {
  test(`${how}: each plan button gives the price and the date of the first payment`, async () => {
    const { ctx, page } = await open('desktop');
    await page.goto(`${base}/courtdraw-app.html`, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    await page.evaluate(openIt);
    const note = page.locator('#modal-paywall .pw-price-note');
    assert(await note.isVisible() && (await note.innerText()) === TERMS, 'the note on the card and the first payment');
    const [under, over] = [await note.boundingBox(), await page.locator('#modal-paywall .pw-sec-btn').first().boundingBox()];
    assert(under.y >= over.y + over.height, 'the note stands under the plan buttons');
    for (const plan of Object.keys(PAID)) {
      if (plan !== 'club') { await page.locator(`.pw-pick [value="${plan}"]`).check(); const line = (await page.locator('.pw-card-line').innerText()).replace(/\s+/g, ' '); assert(line.startsWith(`You need a card. €0 today, then ${PAID[plan]} from ${firstPayment(plan)}.`), line); continue; }
      const said = (await page.locator(`#modal-paywall button[onclick="startCheckout('${plan}')"]`).innerText()).replace(/\s+/g, ' ');
      assert(said.toLowerCase().includes(`free until ${firstPayment(plan)}, then ${PAID[plan]}`.toLowerCase()), `${plan}: ${said}`);
    }
    await ctx.close();
  });
}

test('the account step gives the price and the date for the plan they picked', async () => {
  for (const plan of Object.keys(PAID)) {
    const { ctx, page } = await open('desktop');
    await openPanel(page, plan);
    const said = await page.locator('#paywall-signin-sub').innerText();
    assert(said.includes(`€0 today. ${PAID[plan]} from ${firstPayment(plan)}, unless you cancel before. We e-mail you 3 days before.`), said);
    assert(!(await page.locator('#modal-paywall .pw-price-note').isVisible()), 'said once');
    await ctx.close();
  }
});

test('on a 390x760 phone the main button needs no scrolling', async () => {
  const { ctx, page } = await open('desktop');
  await page.setViewportSize({ width: 390, height: 760 });
  const inView = async (sel) => { const b = await page.locator(sel).boundingBox(); assert(b && b.y >= 0 && b.y + b.height <= 760, `${sel}: ${JSON.stringify(b)}`); };
  await openPanel(page, 'proYearly');
  await inView('#paywall-google-btn'); await inView('#paywall-email-btn');
  await page.evaluate(() => { closeModal('modal-paywall'); openCourtPaywall('Tennis'); });
  await page.waitForTimeout(500);
  await inView('#modal-paywall .modal-body > .pw-cta-primary');
  await page.goto(`${base}/login.html?checkout=proYearly`, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await inView('#signup-btn');
  await ctx.close();
});

test('switching to Sign in reveals password reset', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => paywallToggleMode());
  const r = await page.evaluate(() => ({
    btn: document.getElementById('paywall-email-btn').textContent.trim(),
    resetHidden: document.getElementById('paywall-reset-row').hidden,
  }));
  assert(r.btn === 'Sign in', `expected Sign in, got ${r.btn}`);
  assert(!r.resetHidden, 'reset must be reachable when signing in');
  await ctx.close();
});

test('an address that already has an account switches to Sign in, email kept', async () => {
  const { ctx, page } = await open('desktop', { createError: 'auth/email-already-in-use' });
  await openPanel(page);
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'coach@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(250);
  const r = await page.evaluate(() => ({
    btn: document.getElementById('paywall-email-btn').textContent.trim(),
    email: document.getElementById('paywall-email').value,
    pw: document.getElementById('paywall-password').value,
    err: document.getElementById('paywall-signin-error').textContent,
    pending: localStorage.getItem('courtdraw_pending_checkout'),
  }));
  assert(r.btn === 'Sign in', `must switch to sign in, got ${r.btn}`);
  assert(r.email === 'coach@example.com', 'the email must be kept');
  assert(r.pw === '', 'the password must be cleared');
  assert(/already have an account/i.test(r.err), `message was: ${r.err}`);
  assert(r.pending === 'proYearly', 'the chosen plan must survive');
  await ctx.close();
});

test('a returning user signs in and reaches checkout with the chosen plan', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page, 'proMonthly');
  await page.evaluate(() => paywallToggleMode());
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'back@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(600);
  const order = page.__order;
  assert(order.includes('signInEmail'), 'it should sign in, not create an account');
  assert(!order.includes('createUser'), 'a returning user must not create an account');
  assert(order.includes('checkout'), `checkout must start: ${order.join(' → ')}`);
  const bc = await ga(page, 'begin_checkout');
  assert(bc.some(p => p.plan === 'proMonthly'), 'checkout must carry the chosen plan');
  await ctx.close();
});

// ── Item 4: the order must be certain ───────────────────────────────────────

test('sign-up order is account, user record, username, then checkout', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'new@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(900);
  const order = page.__order.filter(o => ['createUser','setDoc:users:merge','setDoc:users:overwrite','set-username','checkout'].includes(o));
  const seq = order.join(' → ');
  assert(order.indexOf('createUser') === 0, `account must come first: ${seq}`);
  assert(order.findIndex(o => o.startsWith('setDoc:users')) > order.indexOf('createUser'), `record after account: ${seq}`);
  assert(order.indexOf('set-username') > order.findIndex(o => o.startsWith('setDoc:users')),
    `username must follow the record, or the record's write erases it: ${seq}`);
  assert(order.indexOf('checkout') === order.length - 1, `checkout must be last: ${seq}`);
  await ctx.close();
});

test('the new account still has a username once the dust settles', async () => {
  // The heart of item 4. createUserWithEmailAndPassword signs the account in
  // before users/{uid} exists, so the auth handler's autoSetUsername and
  // registerUser's setDoc both write the same document. If setDoc does not
  // merge, or the handler is allowed to race the sequence, the username this
  // assertion looks for is destroyed — and /c/:username then 404s for them.
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'new@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(1400);
  // Read from Node: the page is gone by now, handed off to Stripe.
  const writes = page.__docs.filter(d => d.k.startsWith('users/'));
  const doc = writes.length ? writes[writes.length - 1].doc : null;
  assert(doc, 'the user record must exist');
  assert(doc.username === 'coach_generated',
    `the username must survive the sequence, got ${JSON.stringify(doc)}`);
  assert(doc.plan === 'free', `the record itself must survive too: ${JSON.stringify(doc)}`);
  // And the write that could have erased it must be the merging one.
  assert(page.__order.includes('setDoc:users:merge'),
    `users/{uid} must be written with merge, got ${page.__order.join(' → ')}`);
  const claims = page.__order.filter(o => o === 'set-username').length;
  assert(claims === 1,
    `the sequence must claim a username exactly once, not race itself into ${claims}`);
  await ctx.close();
});

test('the username is written before checkout is reached', async () => {
  // Not merely requested before — completed before. set-username is modelled
  // as slow on purpose, so a missing await shows up as checkout overtaking it.
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'new@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(1400);
  const written = page.__order.indexOf('username-written');
  const checkout = page.__order.indexOf('checkout');
  assert(written !== -1, `the username was never written: ${page.__order.join(' → ')}`);
  assert(checkout !== -1, `checkout never started: ${page.__order.join(' → ')}`);
  assert(written < checkout,
    `checkout overtook the username write: ${page.__order.join(' → ')}`);
  await ctx.close();
});

test('the pending plan is not cleared while the sign-up sequence runs', async () => {
  // __updatePro can run before __currentUser is set and used to clear the plan
  // as stale, losing the very plan the person picked.
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => {
    window.__signupInProgress = true;
    if (typeof window.__updatePro === 'function') window.__updatePro(false, false, null, null, false);
  });
  const pending = await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout'));
  assert(pending === 'proYearly', `the plan must survive the sequence, got ${pending}`);
  await ctx.close();
});

test('the auth handler cannot claim a username while the sequence runs', async () => {
  // Tests the gate directly rather than hoping the timing exposes it. The
  // handler fires on an account with no user record yet, which is exactly the
  // state createUserWithEmailAndPassword leaves behind.
  const { ctx, page } = await open('desktop');
  await page.goto(`${base}/courtdraw-app.html`, { waitUntil: 'load' });
  await page.waitForTimeout(500);

  page.__order.length = 0;
  await page.evaluate(() => {
    window.__signupInProgress = true;
    globalThis.__probe.fireAuth(globalThis.__probe.mkUser('u-race'));
  });
  await page.waitForTimeout(700);
  const during = page.__order.filter(o => o === 'set-username').length;
  assert(during === 0,
    `nothing may claim a username mid-sequence, saw ${during}`);

  // Control: with the sequence finished, the handler must still do its job —
  // otherwise this test would pass even if autoSetUsername were simply broken.
  page.__order.length = 0;
  await page.evaluate(() => {
    window.__signupInProgress = false;
    globalThis.__probe.fireAuth(globalThis.__probe.mkUser('u-later'));
  });
  await page.waitForTimeout(700);
  const after = page.__order.filter(o => o === 'set-username').length;
  assert(after === 1,
    `the handler must still name accounts it finds unnamed, saw ${after}`);
  await ctx.close();
});

test('__currentUser is set by the time the sequence hands over to checkout', async () => {
  // startCheckout reads window.__currentUser and shows the sign-in panel when
  // it is null, so the sequence must not resolve before it is populated. The
  // onAuthStateChanged handler sets it on its second line, synchronously,
  // before its Firestore read — the read is held open here to prove the value
  // does not depend on that read finishing. This pins a property of the
  // handler that the paywall sequence quietly relies on.
  // The Firestore read is held open so the auth handler cannot be the one
  // that sets it: whatever is there when the helper resolves came from the
  // helper. Without that, this only ever measured which path won the race.
  const { ctx, page } = await open('desktop', { getDocDelay: 4000 });
  await openPanel(page);
  const r = await page.evaluate(async () => {
    const out = await window.__createAccountWithEmail('new@example.com', 'password123');
    return { ok: out.ok, uid: window.__currentUser && window.__currentUser.uid };
  });
  assert(r.ok, 'the account should have been created');
  assert(r.uid === 'u-new',
    `__currentUser must be populated when the helper resolves, got ${r.uid}`);
  await ctx.close();
});

test('the welcome email is still sent on the new path', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'new@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(900);
  const order = page.__order;
  assert(order.includes('welcome-email'), 'the welcome email must not be lost');
  await ctx.close();
});

// ── Item 5: a public username must never come from an email address ─────────

test('an account with no display name gets coach_<random>', async () => {
  const { ctx, page } = await open('desktop');
  await page.goto(`${base}/courtdraw-app.html`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({
    empty:  _generateUsernameBase(''),
    undef:  _generateUsernameBase(undefined),
    google: _generateUsernameBase('Alex Grigaut'),
    arity:  _generateUsernameBase.length,
  }));
  assert(/^coach_[a-z0-9]{4,}$/.test(r.empty), `expected coach_<random>, got ${r.empty}`);
  assert(/^coach_/.test(r.undef), `expected coach_<random>, got ${r.undef}`);
  assert(r.empty !== r.undef, 'the generated part must be random, not fixed');
  assert(r.google === 'alex_grigaut', `a Google display name is still used: ${r.google}`);
  assert(r.arity === 1, 'the email argument must be gone, so it cannot be reintroduced');
  await ctx.close();
});

test('no email local part can reach a username, even a flattering one', async () => {
  const { ctx, page } = await open('desktop');
  await page.goto(`${base}/courtdraw-app.html`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const got = await page.evaluate(() => _generateUsernameBase('', 'firstname.lastname@example.com'));
  assert(/^coach_/.test(got), `an address must never become a handle: ${got}`);
  assert(!/firstname|lastname/.test(got), `the address leaked: ${got}`);
  await ctx.close();
});

// ── Item 6: the Facebook and Instagram webviews ─────────────────────────────

for (const env of ['facebook', 'instagram']) {
  test(`${env}: email is offered first and Google is not shown as a dead button`, async () => {
    const { ctx, page } = await open(env);
    await openPanel(page);
    // What is really on screen, not what the attribute says: `hidden` was set
    // here for weeks while a display rule kept the button visible.
    assert(!await page.isVisible('#paywall-google-btn'),
      'Google cannot work here and must not be offered as a button');
    assert(!await page.isVisible('#paywall-signin-or'), 'nor an "or" with nothing beside it');
    assert(await page.isVisible('#paywall-email-form'), 'the email form must be there');
    assert(await page.isVisible('#paywall-inapp-note'), 'with one line about Google');
    assert(await page.locator('#paywall-open-browser').count() === 0,
      'the "Open in your browser" button is gone for good');
    assert(page.url().includes('courtdraw-app.html'), 'it must never auto-redirect');
    await ctx.close();
  });

  test(`${env}: a blocked popup keeps the board and does not bounce to login.html`, async () => {
    const { ctx, page } = await open(env, { popupMode: 'blocked' });
    await openPanel(page);
    await page.evaluate(() => { document.getElementById('paywall-google-btn').hidden = false; });
    await page.evaluate(() => paywallGoogleSignIn());
    await page.waitForTimeout(1800);
    const err = await page.evaluate(() => document.getElementById('paywall-signin-error').textContent);
    assert(page.url().includes('courtdraw-app.html'),
      'leaving this page destroys the drawing, which is the whole bug');
    assert(/does not work inside this app/i.test(err), `expected a plain explanation, got: ${err}`);
    const e = await ga(page, 'signin_error');
    assert(e.some(p => p.error === 'auth/popup-blocked'), 'the failure must be reported');
    await ctx.close();
  });
}

test('a blocked popup in a normal browser keeps the board, the plan and the page', async () => {
  // It used to go to /login.html, which destroyed the drawing in order to
  // offer the same popup again.
  const { ctx, page } = await open('desktop', { popupMode: 'blocked' });
  // A real click, so the first-visit welcome window must be out of the way: a
  // visitor has to close it before they can reach the paywall at all.
  await page.addInitScript(() => localStorage.setItem('cd_welcomed', '1'));
  await openPanel(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(1200);
  assert(page.url().includes('courtdraw-app.html'), `must stay here, got ${page.url()}`);
  assert(await page.isVisible('#paywall-signin-error'), 'the message must be on screen');
  assert(await page.isVisible('#paywall-email-form'), 'with the email form under it');
  assert(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout')) === 'proYearly',
    'and the plan kept');
  await ctx.close();
});

// ── Item 9: GA4, with nothing personal in it ────────────────────────────────

test('signin_shown reports the surface and the plan', async () => {
  const { ctx, page } = await open('instagram');
  await openPanel(page);
  const [p] = await ga(page, 'signin_shown');
  assert(p, 'signin_shown must fire when the panel opens');
  assert(p.mode === 'signup', `mode should be signup, got ${p.mode}`);
  assert(p.in_app_browser === 'instagram', `in_app_browser was ${p.in_app_browser}`);
  assert(p.plan === 'proYearly', `plan was ${p.plan}`);
  await ctx.close();
});

test('signin_method_click and signin_success name the method', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'new@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(700);
  const click = await ga(page, 'signin_method_click');
  const ok    = await ga(page, 'signin_success');
  assert(click.some(p => p.method === 'password'), 'the method must be reported');
  assert(ok.some(p => p.method === 'password'), 'success must be reported');
  await ctx.close();
});

test('sign_up goes through trackSignUp with the paywall_email source', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'new@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(700);
  const su = await ga(page, 'sign_up');
  assert(su.length === 1, `exactly one sign_up, got ${su.length}`);
  assert(su[0].method === 'password', `method was ${su[0].method}`);
  assert(su[0].source === 'paywall_email', `source was ${su[0].source}`);
  await ctx.close();
});

test('a returning sign-in sends no sign_up', async () => {
  const { ctx, page } = await open('desktop');
  await openPanel(page);
  await page.evaluate(() => paywallToggleMode());
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'back@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(700);
  const su = await ga(page, 'sign_up');
  assert(su.length === 0, `a login is not a sign-up, got ${su.length}`);
  await ctx.close();
});

test('no event from this panel carries an email, uid or username', async () => {
  const { ctx, page } = await open('facebook');
  await openPanel(page);
  await page.evaluate(() => {
    document.getElementById('paywall-email').value = 'coach.name@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(700);
  const blob = JSON.stringify(page.__ga.filter(e => /^(signin_|sign_up)/.test(e.name)));
  assert(!/@/.test(blob), `no address may appear: ${blob}`);
  assert(!/coach\.name/.test(blob), 'the address leaked');
  assert(!/u-new|u-ret|u-google/.test(blob), `no uid may appear: ${blob}`);
  await ctx.close();
});

// ── Item 8: login.html keeps the trial terms on both tabs ───────────────────

test('login.html with a pending plan opens on Create account and keeps the trial text', async () => {
  const { ctx, page } = await open('iphone');
  await page.goto(`${base}/login.html?checkout=proYearly`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => ({
    tab: document.getElementById('tab-signup').classList.contains('active'),
    sub: document.querySelector('.card-header p').textContent,
  }));
  assert(before.tab, 'a pending plan should open Create account');
  assert(/€0 today\. First payment/.test(before.sub), `trial terms expected, got: ${before.sub}`);

  // The regression: switchTab replaced this with "no credit card required".
  await page.evaluate(() => switchTab('signup'));
  const after = await page.evaluate(() => document.querySelector('.card-header p').textContent);
  assert(/€0 today\. First payment/.test(after), `the tabs must not overwrite the trial terms: ${after}`);
  assert(!/no credit card required/i.test(after),
    'a trial needs a card, so that promise must not appear');
  await ctx.close();
});

test('login.html sign-up no longer asks for a username', async () => {
  // It was a third required field, with a live check that could reject the
  // chosen name at the last moment, on the screen people were dropping out of.
  const { ctx, page } = await open('iphone');
  await page.goto(`${base}/login.html?mode=signup`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({
    field: !!document.getElementById('signup-username'),
    required: [...document.querySelectorAll('#form-signup [required]')]
      .map(el => el.id || el.type),
  }));
  assert(!r.field, 'the username field must be gone');
  assert(!r.required.some(i => /username/.test(i)),
    `nothing username-shaped may still be required: ${r.required.join(', ')}`);
  assert(r.required.includes('signup-email') && r.required.includes('signup-password'),
    `email and password are still required: ${r.required.join(', ')}`);
  assert(!page.__errs.length, `page errors: ${page.__errs.join(' | ')}`);
  await ctx.close();
});

test('login.html with no plan still says the free plan needs no card', async () => {
  const { ctx, page } = await open('desktop');
  await page.goto(`${base}/login.html?mode=signup`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const sub = await page.evaluate(() => document.querySelector('.card-header p').textContent);
  assert(/no credit card required/i.test(sub), `expected the free-plan copy, got: ${sub}`);
  await ctx.close();
});

// ── Run ────────────────────────────────────────────────────────────────────
const MIME_SRV = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404); return res.end('nf');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

server = MIME_SRV;
await new Promise(r => server.listen(8901, r));
base = 'http://127.0.0.1:8901';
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
