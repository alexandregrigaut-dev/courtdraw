// Tests for the dead ends people hit after something goes wrong at the paywall.
//
// Each of these was reported from the live site after #81 and #82 shipped:
//   - an explicit ?court= link silently losing to a restored draft
//   - "Try again" after a failed checkout ending in "You already have an
//     account", because it re-ran the sign-up
//   - the paywall reopening on a sign-in form for people already signed in
//   - Safari restoring the page from its back/forward cache with the checkout
//     latch still set, after which every plan button does nothing
//   - and the retry offered when the plan could not be read never recovering,
//     because nothing read Firestore a second time
//
// Run: node tests/paywall-recovery.mjs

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
const DRAFT_KEY = 'courtdraw_board_draft';

const AUTH_STUB = `
export function getAuth(){ return { get currentUser(){ return globalThis.__probe.user || null; } }; }
export function onAuthStateChanged(a, cb){ globalThis.__probe.authCb = cb; setTimeout(()=>cb(globalThis.__probe.user || null),0); return ()=>{}; }
export function signInWithPopup(){
  const u = globalThis.__probe.mkUser();
  globalThis.__probe.fireAuth(u);
  return Promise.resolve({ user: u, _tokenResponse:{} });
}
export function getAdditionalUserInfo(){ return { isNewUser: false }; }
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
  const p = globalThis.__probe;
  if (ref && ref.col === 'users') {
    p.reads = (p.reads || 0) + 1;
    console.log('ORDER:readUser');
    if (p.failReads > 0) { p.failReads -= 1; throw new Error('firestore unavailable'); }
  }
  await new Promise(r => setTimeout(r, 60));
  const d = ref && ref.col === 'users' ? p.account : {};
  return { exists: () => !!d, data: () => d || {} };
}
export async function getDocs(){ return { forEach(){}, docs:[], empty:true }; }
export async function setDoc(){} export async function deleteDoc(){}
export const arrayUnion = ()=>({});
`;

let server, base, browser;

async function open(query = '', opts = {}) {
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
    // A hash, not a real URL: the handler assigns it to location.href, and a
    // hash keeps the page and its state alive so the latch can be inspected.
    // A real navigation would destroy everything these tests look at.
    r.fulfill({ status:200, contentType:'application/json',
      body: JSON.stringify({ url: '#checkout' }) });
  });

  const page = await ctx.newPage();
  page.__order = []; page.__errs = []; page.__ga = []; page.__reqs = [];
  page.on('console', m => {
    const t = m.text();
    if (t.startsWith('ORDER:')) page.__order.push(t.slice(6));
    else if (t.startsWith('GA:')) { try { page.__ga.push(JSON.parse(t.slice(3))); } catch {} }
  });
  page.on('pageerror', e => page.__errs.push(String(e).slice(0, 160)));
  page.on('request', r => { if (r.url().includes('create-checkout-session')) page.__reqs.push(r.url()); });

  await page.addInitScript(([o, key]) => {
    globalThis.__probe = {
      account: o.account || { plan: 'free', username: 'coach_free' },
      authCb: null, reads: 0,
      failReads: o.failReads || 0,
      user: o.signedIn ? { uid: 'u-test', email: 'coach@example.com', getIdToken: async () => 'tok' } : null,
      mkUser: () => ({ uid: 'u-test', email: 'coach@example.com', displayName: null,
                       getIdToken: async () => 'tok' }),
      fireAuth: (u) => { globalThis.__probe.user = u;
        if (globalThis.__probe.authCb) { try { globalThis.__probe.authCb(u); } catch {} } },
    };
    if (o.draft) localStorage.setItem(key, o.draft);
    // Anyone who has a draft has been here before, so the first-visit welcome
    // modal would not be up. Left in, it covers the restore offer's button.
    localStorage.setItem('cd_welcomed', '1');
    localStorage.setItem('cd_visit_count', '3');
    const dl = [];
    dl.push = function (...a) {
      for (const x of a) { const e = [...x]; if (e[0] === 'event') console.log('GA:' + JSON.stringify({ name: e[1], params: e[2] || {} })); }
      return Array.prototype.push.apply(this, a);
    };
    globalThis.dataLayer = dl;
  }, [opts, DRAFT_KEY]);

  await page.goto(`${base}/courtdraw-app.html${query}`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  return { ctx, page };
}

// A draft as saveBoardDraft writes it, on a court of its own.
const draftOn = (courtId) => {
  const objects = [{ type:'arrow', nx1:0.1, ny1:0.1, nx2:0.4, ny2:0.5, color:'#ef4444', w:3 }];
  const tokens  = [{ team:'blue', label:'A', pct:[0.3, 0.4] }];
  return JSON.stringify({
    v: 1, courtId, objects, tokens,
    phases: [{ objects, tokens }], currentPhase: 0, ts: Date.now(),
  });
};
const courtNow    = (page) => page.evaluate(() => state.courtId);
const draftExists = (page) => page.evaluate(k => !!localStorage.getItem(k), DRAFT_KEY);
const bodyText    = (page) => page.evaluate(() => document.body.innerText);

// ── Item 4: an explicit court link wins ──────────────────────────────────────

test('?court= beats a restored draft', async () => {
  // Drawn on tennis_singles, then ?court=padel opened. This used to end on
  // tennis_singles: the draft restore runs after init() has set the court and
  // carries a courtId of its own, so the link was silently ignored.
  const { ctx, page } = await open('?court=padel', { draft: draftOn('tennis_singles') });
  assert(await courtNow(page) === 'padel',
    `the link must win, got ${await courtNow(page)}`);
  assert(!page.__errs.length, `page errors: ${page.__errs.join(' | ')}`);
  await ctx.close();
});

test('and the draft is kept and offered, not thrown away', async () => {
  const { ctx, page } = await open('?court=padel', { draft: draftOn('tennis_singles') });
  // It is still the only copy of that work.
  assert(await draftExists(page), 'the draft must survive');
  const txt = await bodyText(page);
  assert(/Restore your last drawing/i.test(txt),
    `they need to be offered it: ${txt.slice(0, 300)}`);
  assert(page.__ga.some(e => e.name === 'board_draft_offered'), 'and it should be reported');
  await ctx.close();
});

test('taking the offer brings the drawing back on its own court', async () => {
  // Signed in on Pro so no court picker or locked-court wall sits over the
  // offer: this test is about the offer itself, not about plan limits.
  const { ctx, page } = await open('?court=padel',
    { draft: draftOn('tennis_singles'), signedIn: true, account: { plan: 'pro' } });
  await page.click('#toast-cta-btn');
  await page.waitForTimeout(500);
  assert(await courtNow(page) === 'tennis_singles',
    `restoring returns to the drawing's court, got ${await courtNow(page)}`);
  const objs = await page.evaluate(() => (state.objects || []).length);
  assert(objs === 1, `and the drawing itself, got ${objs} objects`);
  await ctx.close();
});

test('without a court link the draft still comes back by itself', async () => {
  // The behaviour #82 shipped, which must not regress.
  const { ctx, page } = await open('', { draft: draftOn('tennis_singles') });
  const objs = await page.evaluate(() => (state.objects || []).length);
  assert(objs === 1, `expected the board restored, got ${objs} objects`);
  assert(!(await draftExists(page)), 'and consumed once it is on screen');
  await ctx.close();
});

test('a cancelled checkout still restores even with a court link', async () => {
  // Coming back from Stripe is not someone asking for a sport: the court
  // parameter may still be on the URL, but the board is the point.
  const { ctx, page } = await open('?court=padel&checkout_cancelled=1',
    { draft: draftOn('tennis_singles') });
  assert(await courtNow(page) === 'tennis_singles',
    `the board wins here, got ${await courtNow(page)}`);
  assert(/No charge was made/i.test(await bodyText(page)), 'and they are reassured');
  await ctx.close();
});

// ── Item 5: the retry, and which panel the paywall opens on ──────────────────

test('a retry after a failed checkout does not sign up again', async () => {
  // "Try again" belongs to the sign-in form. Left alone it called
  // createUser a second time and ended on "You already have an account".
  const { ctx, page } = await open('', { signedIn: true });
  await page.evaluate(() => {
    _paywallPlan = 'proYearly';
    paywallSetMode('signup');
    document.getElementById('paywall-email').value = 'coach@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(1200);
  assert(!page.__order.includes('createUser'),
    `no second sign-up: ${page.__order.join(' → ')}`);
  assert(!page.__order.includes('signInEmail'),
    `and no second sign-in: ${page.__order.join(' → ')}`);
  assert(page.__reqs.length === 1,
    `it should retry the checkout itself, got ${page.__reqs.length} requests`);
  await ctx.close();
});

test('the paywall opens on the plans for someone already signed in', async () => {
  // The reported sequence, in order: signed out, pick a plan, get the sign-in
  // step, sign in, then open the paywall again.
  const { ctx, page } = await open('');
  await page.evaluate(() => startCheckout('proYearly', 'test'));
  await page.waitForTimeout(300);
  assert(await page.evaluate(() =>
    document.getElementById('paywall-signin').closest('.modal-body')
      .classList.contains('signin-mode')),
    'precondition: a signed-out visitor really does get the sign-in step');

  await page.evaluate(() => globalThis.__probe.fireAuth(globalThis.__probe.mkUser()));
  await page.waitForTimeout(600);
  await page.evaluate(() => closeModal('modal-paywall'));
  await page.evaluate(() => openPaywall('Unlock everything', 'test'));
  await page.waitForTimeout(300);

  const view = await page.evaluate(() => {
    const panel = document.getElementById('paywall-signin');
    const body  = panel.closest('.modal-body');
    return { panelHidden: panel.hidden, signinMode: body.classList.contains('signin-mode') };
  });
  assert(view.panelHidden, 'the sign-in panel must be hidden');
  assert(!view.signinMode,
    'and the plan list shown: signin-mode was never cleared on the way back in');
  await ctx.close();
});

test('a locked court opens on the plans too', async () => {
  const { ctx, page } = await open('');
  await page.evaluate(() => startCheckout('club', 'test'));
  await page.waitForTimeout(300);
  await page.evaluate(() => globalThis.__probe.fireAuth(globalThis.__probe.mkUser()));
  await page.waitForTimeout(600);
  await page.evaluate(() => closeModal('modal-paywall'));
  await page.evaluate(() => openCourtPaywall('padel'));
  await page.waitForTimeout(300);
  const signinMode = await page.evaluate(() =>
    document.getElementById('paywall-signin').closest('.modal-body').classList.contains('signin-mode'));
  assert(!signinMode, 'the plans, not a sign-in form');
  await ctx.close();
});

// ── Item 6: Safari's back/forward cache ──────────────────────────────────────

test('the plan buttons work again after a back/forward restore', async () => {
  const { ctx, page } = await open('', { signedIn: true });

  // One checkout that reaches the hand-off. The latch is deliberately left set
  // on success, to cover the gap while the page unloads.
  await page.evaluate(() => startCheckout('proYearly', 'test'));
  await page.waitForTimeout(600);
  assert(page.__reqs.length === 1, `expected one request, got ${page.__reqs.length}`);

  // Safari can restore this page from its cache with the latch still set.
  await page.evaluate(() => startCheckout('proYearly', 'test'));
  await page.waitForTimeout(400);
  assert(page.__reqs.length === 1,
    'while the latch is set the button does nothing — this is the reported symptom');

  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.waitForTimeout(200);

  await page.evaluate(() => startCheckout('proYearly', 'test'));
  await page.waitForTimeout(600);
  assert(page.__reqs.length === 2,
    `the button must work again after a restore, got ${page.__reqs.length} requests`);
  await ctx.close();
});

test('an ordinary load does not clear the latch', async () => {
  // persisted is false for a normal navigation. Clearing on that would undo
  // the double-submit guard that stopped one customer getting two
  // subscriptions a minute apart.
  const { ctx, page } = await open('', { signedIn: true });
  await page.evaluate(() => startCheckout('proYearly', 'test'));
  await page.waitForTimeout(600);
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })));
  await page.waitForTimeout(200);
  await page.evaluate(() => startCheckout('proYearly', 'test'));
  await page.waitForTimeout(400);
  assert(page.__reqs.length === 1,
    `the guard must still hold, got ${page.__reqs.length} requests`);
  await ctx.close();
});

// ── Item 8: the retry has to actually retry ──────────────────────────────────

test('a retry after an unreadable plan reads Firestore again', async () => {
  // Reproduced on the live site: one failed read, then Firestore working, and
  // three retries all returned the same error. __planState held
  // { error: true }, which satisfies the uid check in planStateForUid, so
  // nothing ever read users/{uid} a second time.
  const { ctx, page } = await open('', { failReads: 1, account: { plan: 'free' } });

  await page.evaluate(() => {
    _paywallPlan = 'proYearly';
    paywallSetMode('signin');
    document.getElementById('paywall-email').value = 'coach@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(1500);

  const err = await page.evaluate(() =>
    document.getElementById('paywall-signin-error').textContent);
  assert(/could not be checked/i.test(err), `expected the plan error first, got "${err}"`);
  assert(page.__reqs.length === 0, 'and no checkout while the plan is unknown');
  const readsBefore = await page.evaluate(() => globalThis.__probe.reads);

  // Firestore is working now. Tap Try again.
  await page.evaluate(() => paywallEmailSubmit());
  await page.waitForTimeout(1500);

  const readsAfter = await page.evaluate(() => globalThis.__probe.reads);
  assert(readsAfter > readsBefore,
    `the retry must re-read users/{uid}: reads went ${readsBefore} → ${readsAfter}`);
  assert(page.__reqs.length === 1,
    `and this time it reaches checkout, got ${page.__reqs.length} requests`);
  await ctx.close();
});

test('a re-read in flight is waited for, not answered from the stale error', async () => {
  // __refreshPlanState clears __planState before reading. Without that, anyone
  // polling planStateForUid while the read is in flight is handed the very
  // { error: true } the refresh exists to replace — and for an existing
  // subscriber that answer is the difference between a refusal and a second
  // charge.
  const { ctx, page } = await open('', { failReads: 1, account: { plan: 'pro' } });
  await page.evaluate(() => {
    _paywallPlan = 'proYearly';
    paywallSetMode('signin');
    document.getElementById('paywall-email').value = 'coach@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(1500);
  assert(await page.evaluate(() => !!(window.__planState && window.__planState.error)),
    'precondition: the plan is recorded as unreadable');

  const answer = await page.evaluate(async () => {
    window.__refreshPlanState();              // deliberately not awaited
    const s = await planStateForUid('u-test', 3000);
    return s ? { error: !!s.error, plan: s.plan || null } : null;
  });
  assert(answer && !answer.error,
    `a poller must wait for the new answer, got ${JSON.stringify(answer)}`);
  assert(answer.plan === 'pro', `and get the real plan, got ${answer.plan}`);
  await ctx.close();
});

test('a retry that fails again says so rather than charging', async () => {
  const { ctx, page } = await open('', { failReads: 9, account: { plan: 'pro' } });
  await page.evaluate(() => {
    _paywallPlan = 'proYearly';
    paywallSetMode('signin');
    document.getElementById('paywall-email').value = 'coach@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => paywallEmailSubmit());
  await page.waitForTimeout(1500);
  const err = await page.evaluate(() =>
    document.getElementById('paywall-signin-error').textContent);
  assert(/could not be checked/i.test(err), `expected the error to persist, got "${err}"`);
  assert(page.__reqs.length === 0,
    'and an existing Pro must never be sent to checkout on an unknown plan');
  await ctx.close();
});

test('a recovered read still refuses an existing subscriber', async () => {
  // The recovery must not become a way past the duplicate-charge guard.
  const { ctx, page } = await open('', { failReads: 1, account: { plan: 'pro' } });
  await page.evaluate(() => {
    _paywallPlan = 'proYearly';
    paywallSetMode('signin');
    document.getElementById('paywall-email').value = 'coach@example.com';
    document.getElementById('paywall-password').value = 'password123';
    return paywallEmailSubmit();
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => paywallEmailSubmit());
  await page.waitForTimeout(1500);
  assert(page.__reqs.length === 0,
    `an existing Pro must not reach checkout, got ${page.__reqs.length} requests`);
  assert(/already on CourtDraw Pro/i.test(await bodyText(page)),
    'and should be told their plan is active');
  await ctx.close();
});

// ── Run ──────────────────────────────────────────────────────────────────────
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
await new Promise(r => server.listen(8904, r));
base = 'http://127.0.0.1:8904';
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
