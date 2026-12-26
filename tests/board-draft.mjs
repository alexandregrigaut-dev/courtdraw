// Tests for keeping the board someone is in the middle of drawing.
//
// state.objects, state.tokenPositions and state.phases live only in memory,
// and the undo stack with them. Nothing persisted the board, so any full-page
// navigation destroyed it — most painfully the trip to Stripe, which people
// take in order to keep working on exactly that drawing, and the old trip to
// /login.html before the paywall gained its own sign-in.
//
// These drive the real page in Chromium with Firebase and GA4 stubbed, the
// same harness as tests/paywall-signin.mjs. What they cannot cover: a real
// iOS pagehide, a real Stripe round trip, or Safari's own back/forward cache.
//
// Run: node tests/board-draft.mjs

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

const STUB = `
export function getAuth(){ return { currentUser:null, authStateReady(){ return Promise.resolve(); } }; }
export function onAuthStateChanged(a, cb){ setTimeout(()=>cb(null),0); return ()=>{}; }
export function signInWithPopup(){ return Promise.reject({ code:'auth/popup-blocked' }); }
export function getAdditionalUserInfo(){ return { isNewUser:true }; }
export function GoogleAuthProvider(){}
export function signOut(){ return Promise.resolve(); }
export function setPersistence(){ return Promise.resolve(); }
export const browserLocalPersistence = {}, browserSessionPersistence = {};
export function createUserWithEmailAndPassword(){ return Promise.resolve({ user:{ uid:'u1', email:'a@b.c', displayName:null, getIdToken:async()=>'t' } }); }
export function signInWithEmailAndPassword(){ return Promise.resolve({ user:{ uid:'u1', email:'a@b.c', displayName:null, getIdToken:async()=>'t' } }); }
export function sendPasswordResetEmail(){ return Promise.resolve(); }
`;
const FS_STUB = `
export function getFirestore(){ return {}; }
export function doc(){ return {}; } export function collection(){ return {}; }
export async function getDoc(){ return { exists:()=>false, data:()=>({}) }; }
export async function getDocs(){ return { forEach(){}, docs:[], empty:true }; }
export async function setDoc(){} export async function deleteDoc(){}
export const arrayUnion = ()=>({});
`;

let server, base, browser;
const DRAFT_KEY = 'courtdraw_board_draft';

async function open(query = '', seed = null) {
  const ctx = await browser.newContext();
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    r.fulfill({ status:200, contentType:'text/javascript',
      body: u.includes('firebase-auth') ? STUB
          : u.includes('firebase-firestore') ? FS_STUB
          : 'export function initializeApp(){ return {}; }' });
  });
  for (const g of ['**://www.googletagmanager.com/**','**://connect.facebook.net/**','**://fonts.bunny.net/**'])
    await ctx.route(g, r => r.fulfill({ status:200, contentType:'text/javascript', body:'' }));
  await ctx.route('**/.netlify/functions/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  // Registered before the specific route below: Playwright gives precedence to
  // the handler added last, so a catch-all added last silently swallows it —
  // which sent every "Stripe" navigation in these tests to /undefined.
  await ctx.route('**/api/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  await ctx.route('**/api/create-checkout-session', r =>
    r.fulfill({ status:200, contentType:'application/json', body: JSON.stringify({ url:'https://stripe.test/pay' }) }));
  await ctx.route('**://stripe.test/**', r => r.abort());

  const page = await ctx.newPage();
  page.__errs = []; page.__ga = []; page.__body = [];
  page.on('pageerror', e => page.__errs.push(String(e).slice(0, 160)));
  page.on('console', m => {
    const t = m.text();
    if (t.startsWith('GA:')) { try { page.__ga.push(JSON.parse(t.slice(3))); } catch {} }
    if (t.startsWith('BODY:')) { try { page.__body.push(JSON.parse(t.slice(5))); } catch {} }
  });
  await page.addInitScript(([k, s]) => {
    if (s) localStorage.setItem(k, s);
    const dl = [];
    dl.push = function (...a) {
      for (const x of a) { const e = [...x]; if (e[0] === 'event') console.log('GA:' + JSON.stringify({ name: e[1], params: e[2] || {} })); }
      return Array.prototype.push.apply(this, a);
    };
    globalThis.dataLayer = dl;
    const of_ = window.fetch;
    window.fetch = (u, o) => {
      if (String(u).includes('create-checkout-session') && o && o.body) console.log('BODY:' + o.body);
      return of_(u, o);
    };
  }, [DRAFT_KEY, seed]);
  await page.goto(`${base}/courtdraw-app.html${query}`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  return { ctx, page };
}

// A board with something on it, as the app would hold it.
const drawn = (n = 2) => ({
  objects: Array.from({ length: n }, (_, i) => ({ type:'arrow', nx1:0.1*i, ny1:0.1, nx2:0.4, ny2:0.5, color:'#ef4444', w:3 })),
  // The real shape: repositionTokens reads pct[0] and pct[1].
  tokens:  [{ team:'blue', label:'A', pct:[0.3, 0.4] }],
});
async function drawOnBoard(page, n = 2) {
  await page.evaluate(([d]) => {
    state.objects = d.objects;
    state.tokenPositions = d.tokens;
    state.phases = [{ objects: d.objects, tokens: d.tokens }];
    state.currentPhase = 0;
  }, [drawn(n)]);
}
// Every page keeps its drawing under a name of its own, which starts the same.
const readDraft = (page) => page.evaluate(k => {
  const name = Object.keys(localStorage).find(n => n.startsWith(k));
  return name ? JSON.parse(localStorage.getItem(name)) : null;
}, DRAFT_KEY);
const isDraft = (e) => e.name.startsWith(DRAFT_KEY);

// ── 1. The board survives each navigation ──────────────────────────────────

test('nothing is stored for an untouched board', async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => saveBoardDraft());
  assert(await readDraft(page) === null, 'an empty board is not worth restoring');
  assert(!page.__errs.length, `page errors: ${page.__errs.join(' | ')}`);
  await ctx.close();
});

test('the board is saved on the way to Stripe', async () => {
  const { ctx, page } = await open();
  await drawOnBoard(page, 3);
  await page.evaluate(() => {
    window.__currentUser = { uid:'u1', getIdToken: async () => 't' };
    return startCheckout('proYearly', 'test');
  });
  await page.waitForTimeout(900);
  // Read from the context, not the page: it has gone to Stripe by now.
  const raw = await ctx.storageState();
  const origin = raw.origins.find(o => o.localStorage.some(isDraft));
  const d = JSON.parse(origin.localStorage.find(isDraft).value);
  assert(d.objects.length === 3, `all three arrows must be kept, got ${d.objects.length}`);
  assert(d.tokens.length === 1, 'the players must be kept too');
  assert(d.courtId, 'the court must be recorded, or it comes back on the wrong one');
  await ctx.close();
});

test('the board is saved before the hand-off, not left to the unload handler', async () => {
  // Distinguishes the explicit save in startCheckout from the pagehide net.
  // Both fire on the way to Stripe, so with the nets in place a mutant that
  // deletes the explicit save still passes — pagehide quietly covers for it in
  // Chromium, and iOS Safari is exactly where that cover cannot be relied on.
  // Removing the nets first leaves only the explicit call to do the work.
  const { ctx, page } = await open();
  await drawOnBoard(page, 3);
  const removed = await page.evaluate(() => {
    if (typeof saveBoardDraft !== 'function') return false;
    window.removeEventListener('pagehide', saveBoardDraft);
    window.removeEventListener('beforeunload', saveBoardDraft);
    return true;
  });
  assert(removed, 'the nets are registered with a named handler so they can be removed here');

  // Nothing stored yet: proves the nets are really gone and the draft that
  // appears below was written on the way out, not earlier.
  assert(await readDraft(page) === null, 'no draft should exist before the hand-off');

  await page.evaluate(() => {
    window.__currentUser = { uid:'u1', getIdToken: async () => 't' };
    startCheckout('proYearly', 'test');       // not waited for: it leaves the page
  });
  await page.waitForTimeout(1000);

  const st = await ctx.storageState();
  const origin = st.origins.find(o => o.localStorage.some(isDraft));
  assert(origin, 'the explicit save before the redirect is the only thing that could have written it');
  const d = JSON.parse(origin.localStorage.find(isDraft).value);
  assert(d.objects.length === 3, `with the work on it, got ${d.objects.length}`);
  await ctx.close();
});

test('cancelling in Stripe is told to come back to the board', async () => {
  const { ctx, page } = await open();
  await drawOnBoard(page);
  await page.evaluate(() => {
    window.__currentUser = { uid:'u1', getIdToken: async () => 't' };
    return startCheckout('proMonthly', 'test');
  });
  await page.waitForTimeout(900);
  const body = page.__body[0];
  assert(body, 'the checkout request was never sent');
  assert(body.returnTo === 'app',
    `the request must say where it started, got ${JSON.stringify(body.returnTo)}`);
  await ctx.close();
});

test('the board comes back on the next load', async () => {
  const { ctx, page } = await open();
  await drawOnBoard(page, 4);
  await page.evaluate(() => saveBoardDraft());
  const saved = await readDraft(page);
  await ctx.close();

  const second = await open('', JSON.stringify(saved));
  const r = await second.page.evaluate(() => ({
    objects: state.objects.length,
    tokens: state.tokenPositions.length,
    court: state.courtId,
  }));
  assert(r.objects === 4, `all four arrows must return, got ${r.objects}`);
  assert(r.tokens === 1, 'the players must return');
  assert(r.court === saved.courtId, 'on the court they were drawn on');
  assert(!second.page.__errs.length, `page errors: ${second.page.__errs.join(' | ')}`);
  await second.ctx.close();
});

test('returning from a cancelled checkout says no charge was made', async () => {
  const { ctx, page } = await open();
  await drawOnBoard(page);
  await page.evaluate(() => saveBoardDraft());
  const saved = await readDraft(page);
  await ctx.close();

  const second = await open('?checkout_cancelled=1', JSON.stringify(saved));
  const r = await second.page.evaluate(() => ({
    objects: state.objects.length,
    url: location.search,
    toast: document.body.innerText.includes('No charge was made'),
  }));
  assert(r.objects === 2, 'the board must come back after a cancel');
  assert(r.toast, 'they must be told nothing was charged');
  assert(r.url === '', `the marker must be cleaned off the URL, got ${r.url}`);
  await second.ctx.close();
});

// ── 2. It never destroys newer work ────────────────────────────────────────

test('a board already drawn on is not replaced by an older draft', async () => {
  const { ctx, page } = await open();
  await drawOnBoard(page, 5);
  const kept = await page.evaluate(() => {
    // A draft arrives while there is newer work on screen.
    localStorage.setItem('courtdraw_board_draft', JSON.stringify({
      v: 1, courtId: state.courtId, objects: [{ type:'arrow' }], tokens: [],
      phases: [{ objects: [{ type:'arrow' }], tokens: [] }], currentPhase: 0, ts: Date.now(),
    }));
    const restored = restoreBoardDraft();
    return { restored, objects: state.objects.length,
             draftStillThere: !!localStorage.getItem('courtdraw_board_draft') };
  });
  assert(kept.restored === false, 'it must refuse to overwrite newer work');
  assert(kept.objects === 5, `the newer board must be untouched, got ${kept.objects}`);
  assert(kept.draftStillThere,
    'and the draft must not be destroyed either — it is still the only copy of something');
  await ctx.close();
});

test('saved plays are never touched by a restore', async () => {
  const { ctx, page } = await open();
  await drawOnBoard(page);
  await page.evaluate(() => saveBoardDraft());
  const saved = await readDraft(page);
  await ctx.close();

  const second = await open('', JSON.stringify(saved));
  const r = await second.page.evaluate(() => {
    // A library that already holds work.
    state.savedTactics = [
      { id:'a', name:'Serve +1', objects:[{type:'arrow'}], tokens:[], phases:[], ts: 1 },
      { id:'b', name:'Doubles press', objects:[], tokens:[], phases:[], ts: 2 },
    ];
    saveToStorage();
    const before = JSON.stringify(state.savedTactics);
    localStorage.setItem('courtdraw_board_draft', JSON.stringify({
      v:1, courtId: state.courtId, objects:[{type:'arrow'}], tokens:[],
      phases:[{objects:[{type:'arrow'}],tokens:[]}], currentPhase:0, ts: Date.now(),
    }));
    state.objects = []; state.tokenPositions = []; state.phases = [{objects:[],tokens:[]}];
    restoreBoardDraft();
    return { before, after: JSON.stringify(state.savedTactics),
             count: state.savedTactics.length };
  });
  assert(r.count === 2, `the library must still hold exactly its two plays, got ${r.count}`);
  assert(r.before === r.after, 'no saved play may be changed, reordered or duplicated');
  await second.ctx.close();
});

test('a restored board is not restored a second time', async () => {
  const { ctx, page } = await open();
  await drawOnBoard(page, 3);
  await page.evaluate(() => saveBoardDraft());
  const saved = await readDraft(page);
  await ctx.close();

  const second = await open('', JSON.stringify(saved));
  const r = await second.page.evaluate(() => {
    const afterFirst = localStorage.getItem('courtdraw_board_draft');
    // Wipe the board as a navigation would, then try again.
    state.objects = []; state.tokenPositions = []; state.phases = [{objects:[],tokens:[]}];
    const again = restoreBoardDraft();
    return { cleared: afterFirst === null, again, objects: state.objects.length };
  });
  assert(r.cleared, 'the draft must be cleared once it is back on screen');
  assert(r.again === false, 'and must not come back a second time');
  assert(r.objects === 0, 'so nothing is duplicated onto the board');
  await second.ctx.close();
});

test('a stale draft is discarded rather than resurrected', async () => {
  const old = {
    v: 1, courtId: 'tennis_singles', objects: [{ type:'arrow' }], tokens: [],
    phases: [{ objects: [{ type:'arrow' }], tokens: [] }], currentPhase: 0,
    ts: Date.now() - (31 * 24 * 60 * 60 * 1000),
  };
  const { ctx, page } = await open('', JSON.stringify(old));
  const r = await page.evaluate(() => ({
    objects: state.objects.length,
    draft: localStorage.getItem('courtdraw_board_draft'),
  }));
  assert(r.objects === 0, 'a board of last month must not reappear unannounced');
  assert(r.draft === null, 'and must not sit in storage forever');
  await ctx.close();
});

test('a malformed draft is discarded without breaking the page', async () => {
  // A draft written by a version this build does not know. Deliberately shaped
  // so it WOULD load if the version gate were dropped — a fixture that could
  // not load either way tests nothing. The rule is that an unrecognised
  // version is not read, however familiar parts of it look.
  const future = JSON.stringify({
    v: 2, ts: Date.now(), courtId: 'tennis_singles',
    objects: [{ type:'arrow', nx1:0.1, ny1:0.1, nx2:0.4, ny2:0.5, color:'#ef4444', w:3 }],
    tokens: [{ team:'blue', label:'A', pct:[0.3, 0.4] }],
    phases: [{ objects: [{ type:'arrow', nx1:0.1, ny1:0.1, nx2:0.4, ny2:0.5 }], tokens: [] }],
    currentPhase: 0,
  });
  for (const bad of ['{"v":99}', 'not json at all', '{"v":1,"ts":"soon"}', future]) {
    const { ctx, page } = await open('', bad);
    const r = await page.evaluate(() => ({
      objects: state.objects.length,
      draft: localStorage.getItem('courtdraw_board_draft'),
    }));
    assert(r.objects === 0, `a bad draft must not land on the board: ${bad}`);
    assert(r.draft === null, `and must be cleared: ${bad}`);
    assert(!page.__errs.length, `${bad} threw: ${page.__errs.join(' | ')}`);
    await ctx.close();
  }
});

// ── 3. Boards that belong to someone else ──────────────────────────────────

test('a shared board is not kept as this visitor’s draft', async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => {
    document.body.classList.add('share-view');
    state.objects = [{ type:'arrow' }];
    state.phases = [{ objects: [{ type:'arrow' }], tokens: [] }];
  });
  const stored = await page.evaluate(() => saveBoardDraft());
  assert(stored === false, 'someone else’s board must not become your draft');
  assert(await readDraft(page) === null, 'and nothing may be written');
  await ctx.close();
});

test('a queued community play is left to load without a draft fighting it', async () => {
  const draft = {
    v:1, courtId:'tennis_singles', objects:[{type:'arrow'}], tokens:[],
    phases:[{objects:[{type:'arrow'}],tokens:[]}], currentPhase:0, ts: Date.now(),
  };
  const { ctx, page } = await open('?loadplay=1', JSON.stringify(draft));
  const r = await page.evaluate(() => ({
    objects: state.objects.length,
    draft: localStorage.getItem('courtdraw_board_draft'),
  }));
  assert(r.objects === 0, 'the draft must stand aside for a play they asked for');
  assert(r.draft !== null, 'but must be kept, not thrown away');
  await ctx.close();
});

// ── 4. Multi-phase boards ──────────────────────────────────────────────────

test('every phase comes back, and the one they were on', async () => {
  const d = {
    v: 1, courtId: 'tennis_singles',
    objects: [{ type:'arrow', nx1:0.2 }],
    tokens: [],
    phases: [
      { objects: [{ type:'arrow', nx1:0.1 }], tokens: [] },
      { objects: [{ type:'arrow', nx1:0.2 }], tokens: [] },
      { objects: [{ type:'arrow', nx1:0.3 }], tokens: [] },
    ],
    currentPhase: 1,
    ts: Date.now(),
  };
  const { ctx, page } = await open('', JSON.stringify(d));
  const r = await page.evaluate(() => ({
    phases: state.phases.length,
    current: state.currentPhase,
  }));
  assert(r.phases === 3, `all three phases must return, got ${r.phases}`);
  assert(r.current === 1, `and the phase they were on, got ${r.current}`);
  await ctx.close();
});

test('work on another phase counts as a board worth keeping', async () => {
  const { ctx, page } = await open();
  const stored = await page.evaluate(() => {
    // Current phase empty, phase 2 has the work.
    state.objects = []; state.tokenPositions = [];
    state.phases = [{ objects: [], tokens: [] }, { objects: [{ type:'arrow' }], tokens: [] }];
    state.currentPhase = 0;
    return saveBoardDraft();
  });
  assert(stored, 'a board with work on another phase is not an empty board');
  await ctx.close();
});

// ── 5. Where Stripe is told to send a cancellation ─────────────────────────

test('the cancel path is an allowlist, not a caller-supplied URL', async () => {
  const { cancelPathFor } = await import('../netlify/functions/_checkout-return.js');
  assert(cancelPathFor('app') === '/courtdraw-app.html?checkout_cancelled=1',
    'a checkout started in the app returns to the app');
  assert(cancelPathFor('pricing') === '/#pricing',
    'one started on the pricing page returns there');
  // cancel_url is handed to Stripe and comes back as a link the customer is
  // sent to, so anything the caller could aim elsewhere is an open redirect.
  for (const hostile of ['//evil.example', 'https://evil.example', '/../../evil',
                         'app/../../evil', 'APP', '', null, undefined, 0,
                         ['app'], { toString: () => 'app' }, 'constructor',
                         '__proto__', 'toString']) {
    assert(cancelPathFor(hostile) === '/#pricing',
      `${JSON.stringify(hostile)} must fall back to pricing, got ${cancelPathFor(hostile)}`);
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
await new Promise(r => server.listen(8902, r));
base = 'http://127.0.0.1:8902';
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
