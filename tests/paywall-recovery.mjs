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
export function getAuth(){
  return {
    get currentUser(){ return globalThis.__probe.user || null; },
    // Resolves when Firebase has finished starting, which on a phone includes
    // loading what the popup needs. slowAuthMs is that time on a bad line.
    authStateReady(){
      const p = globalThis.__probe;
      return new Promise(r => setTimeout(() => { p.started = true; r(); }, p.slowAuthMs || 0));
    },
  };
}
export function onAuthStateChanged(a, cb){ globalThis.__probe.authCb = cb; setTimeout(()=>cb(globalThis.__probe.user || null),0); return ()=>{}; }
export async function signInWithPopup(){
  console.log('ORDER:popup');
  const p = globalThis.__probe;
  // Safari blocks a window opened after a wait. That is a tap before Firebase
  // has started, or anything awaited between the tap and this call.
  // tests/google-first-tap.mjs checks the same thing against real Firebase.
  if (!p.started || p.awaitedSinceTap) {
    const e = new Error('popup blocked'); e.code = 'auth/popup-blocked';
    throw e;
  }
  if (p.popupError) {
    const e = new Error('failed'); e.code = p.popupError;
    throw e;
  }
  const u = p.mkUser();
  p.fireAuth(u);
  // Firebase announces the user before this call returns.
  if (p.popupReturnMs) await new Promise(r => setTimeout(r, p.popupReturnMs));
  return { user: u, _tokenResponse:{} };
}
export function getAdditionalUserInfo(){ return { isNewUser: !!globalThis.__probe.isNewUser }; }
export function GoogleAuthProvider(){}
export function signOut(){ return Promise.resolve(); }
export function setPersistence(a, p){
  console.log('ORDER:setPersistence');
  const probe = globalThis.__probe;
  probe.persistenceCalls = (probe.persistenceCalls || 0) + 1;
  probe.lastPersistence = p === globalThis.__sessionPersistence ? 'session' : 'local';
  // Awaiting this after the tap is exactly what spent the gesture.
  return new Promise(r => setTimeout(() => {
    if (probe.tapOpen) probe.awaitedSinceTap = true;
    r();
  }, 20));
}
export const browserLocalPersistence = {};
export const browserSessionPersistence = {};
globalThis.__sessionPersistence = browserSessionPersistence;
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
export async function setDoc(ref, data, opts){
  const p = globalThis.__probe;
  if (p.writeMs) await new Promise(r => setTimeout(r, p.writeMs));
  if (ref && ref.col === 'users' && 'plan' in data) console.log('ORDER:recordWritten');
  (p.writes = p.writes || []).push({ col: ref && ref.col, data, merge: !!(opts && opts.merge) });
  // What a real write does: later reads see it.
  if (ref && ref.col === 'users') p.account = Object.assign({}, p.account || {}, data);
}
export async function deleteDoc(){}
export const arrayUnion = ()=>({});
`;

let server, base, browser;

// The in-app browsers are identified by user agent, and the sign-in panel's
// alignment only shows up at a phone width, so both are context options.
const UA = {
  safari:    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'
           + ' (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'
           + ' (KHTML, like Gecko) Mobile/15E148 Instagram 302.0.0.23.113',
  facebook:  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'
           + ' (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/452.0.0.38.108]',
};

async function open(query = '', opts = {}) {
  const mails = [];
  const ctx = await browser.newContext(Object.assign({},
    opts.ua ? { userAgent: opts.ua } : null,
    opts.width ? { viewport: { width: opts.width, height: 844 } } : null));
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
  // As the real function does: it creates users/{uid} when there is none.
  await ctx.route('**/.netlify/functions/set-username', async r => {
    const { username } = JSON.parse(r.request().postData() || '{}');
    await r.request().frame().evaluate(u => {
      const p = globalThis.__probe;
      p.usernameSetWithoutRecord = !p.account;
      p.account = Object.assign({}, p.account || {}, { username: u });
    }, username);
    r.fulfill({ status:200, contentType:'application/json', body:'{}' });
  });
  // Catch-all first: Playwright prefers the handler registered last.
  await ctx.route('**/api/**', r => r.fulfill({ status:200, contentType:'application/json', body:'{}' }));
  // After the catch-all: Playwright prefers the handler registered last.
  await ctx.route('**/api/send-email', async r => {
    let body = {};
    try { body = JSON.parse(r.request().postData() || '{}'); } catch {}
    mails.push(body);
    // A real function takes a while to answer. Instant replies here hid a bug:
    // the sign-up finished before the app had read the plan, which never
    // happens in production.
    if (opts.slowApiMs) await new Promise(ok => setTimeout(ok, opts.slowApiMs));
    r.fulfill({ status:200, contentType:'application/json', body:'{"sent":true}' });
  });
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
  page.on('request', r => { if (r.url().includes('create-checkout-session')) { page.__reqs.push(r.url()); page.__order.push('checkout'); } });

  await page.addInitScript(([o, key]) => {
    globalThis.__probe = {
      // noAccount models a uid with no users/{uid} document at all, which is
      // what a first Google sign-in used to leave behind.
      account: o.noAccount ? null : (o.account || { plan: 'free', username: 'coach_free' }),
      isNewUser: !!o.isNewUser,
      slowAuthMs: o.slowAuthMs || 0,
      popupError: o.popupError || null,
      tapOpen: false,
      awaitedSinceTap: false,
      persistenceCalls: 0,
      lastPersistence: null,
      resolverEager: false,
      resolverLoaded: false,
      writes: [],
      authCb: null, reads: 0,
      failReads: o.failReads || 0,
      writeMs: o.writeMs || 0,
      popupReturnMs: o.popupReturnMs || 0,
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
    localStorage.setItem('courtdraw_free_court', 'tennis_singles');
    const dl = [];
    dl.push = function (...a) {
      for (const x of a) { const e = [...x]; if (e[0] === 'event') console.log('GA:' + JSON.stringify({ name: e[1], params: e[2] || {} })); }
      return Array.prototype.push.apply(this, a);
    };
    globalThis.dataLayer = dl;
  }, [opts, DRAFT_KEY]);

  await page.goto(`${base}/courtdraw-app.html${query}`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  return { ctx, page, mails };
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

// ── Item 4: the court link, the draft, and never losing a drawing ───────
//
// These draw with real pointer events and move between pages with real
// navigations. The first version of this section seeded a draft into
// localStorage and never reloaded, which is why it passed while three ways of
// losing a drawing went unnoticed.

const CANVAS = '#drawing-canvas';
const MAIN_KEY = 'courtdraw_board_draft';
const HELD_KEY = 'courtdraw_board_draft_held';

// Draw one arrow on the board, the way a person does.
async function drawReal(page) {
  // Anything modal would swallow the pointer. A returning visitor with a
  // chosen court has none of these up; closing them keeps the test honest
  // about what it is measuring.
  await page.evaluate(() => {
    document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
  });
  const box = await page.evaluate(sel => {
    const c = document.querySelector(sel);
    return c ? c.getBoundingClientRect().toJSON() : null;
  }, CANVAS);
  assert(box, 'no drawing canvas');
  await page.mouse.move(box.x + box.width * 0.30, box.y + box.height * 0.30);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.52, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const n = await page.evaluate(() => (state.objects || []).length);
  assert(n > 0, 'the drawing did not register, so the test proves nothing');
  return n;
}

// A real navigation, which is what fires pagehide and runs the save.
async function goTo(page, query) {
  await page.goto(`${base}/courtdraw-app.html${query}`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
}

const objectCount = (page) => page.evaluate(() => (state.objects || []).length);
const slots = (page) => page.evaluate(([m, h]) => {
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const a = read(m), b = read(h);
  return { main: a && a.courtId, held: b && b.courtId };
}, [MAIN_KEY, HELD_KEY]);

test('a drawing on the court in the link comes back on reload', async () => {
  // Reported: open ?court=padel, draw, reload. Main restores the drawing;
  // #85 showed an empty padel court with an offer instead, because the court
  // link was made to win over a draft that was for that very court.
  const { ctx, page } = await open('?court=padel', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  assert(await courtNow(page) === 'padel', `still padel, got ${await courtNow(page)}`);
  assert(await objectCount(page) === 1,
    `the drawing must be back, got ${await objectCount(page)} objects`);
  assert(!/Restore your last drawing/i.test(await bodyText(page)),
    'and restored, not offered: this is the same court');
  await ctx.close();
});

test('and reloading again does not destroy it', async () => {
  // Reported: reload a second time without tapping and the draft is gone.
  // saveBoardDraft saw an untouched board and cleared the slot the offer was
  // still pointing at.
  const { ctx, page } = await open('?court=padel', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await goTo(page, '?court=padel');
  assert(await objectCount(page) === 1,
    `the drawing must survive a second reload, got ${await objectCount(page)} objects`);
  await ctx.close();
});

test('a drawing offered on another court survives leaving the page', async () => {
  // Reported: draw on tennis, open ?court=padel, leave without tapping the
  // offer, and the drawing is deleted.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  assert(await courtNow(page) === 'padel', `the link wins, got ${await courtNow(page)}`);
  assert(/Restore your last drawing/i.test(await bodyText(page)),
    'the drawing is offered, since the courts differ');

  await goTo(page, '?court=padel');          // left without answering the offer
  const held = await slots(page);
  assert(held.main === 'tennis_singles' || held.held === 'tennis_singles',
    `the tennis drawing must still be held, slots: ${JSON.stringify(held)}`);
  assert(/Restore your last drawing/i.test(await bodyText(page)),
    'and offered again rather than quietly dropped');
  await ctx.close();
});

test('taking the offer on an untouched board restores it', async () => {
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await page.click('#toast-cta-btn');
  await page.waitForTimeout(600);
  assert(await courtNow(page) === 'tennis_singles',
    `back to the drawing's court, got ${await courtNow(page)}`);
  assert(await objectCount(page) === 1, 'with the drawing on it');
  await ctx.close();
});

test('tapping the offer after drawing asks instead of doing nothing', async () => {
  // Reported: draw on the new court, tap "Restore your last drawing", and
  // nothing happens with no message, because restoreBoardDraft returns false
  // on a board that has been drawn on.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);                      // new work on the new court
  await page.click('#toast-cta-btn');
  await page.waitForTimeout(600);
  const txt = await bodyText(page);
  assert(/Replace what you have drawn/i.test(txt),
    `it must say something: ${txt.slice(0, 200)}`);
  assert(await courtNow(page) === 'padel', 'and not replace the new work unasked');
  assert(await objectCount(page) === 1, 'which is still on the board');
  await ctx.close();
});

test('and replacing keeps the board it replaced', async () => {
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);
  await page.click('#toast-cta-btn');        // the offer
  await page.waitForTimeout(600);
  await page.click('#toast-cta-btn');        // Replace it
  await page.waitForTimeout(600);
  assert(await courtNow(page) === 'tennis_singles',
    `the earlier drawing is back, got ${await courtNow(page)}`);
  const kept = await slots(page);
  assert(kept.main === 'padel' || kept.held === 'padel',
    `and the padel board is kept, slots: ${JSON.stringify(kept)}`);
  await ctx.close();
});

test('drawing while an offer is open does not overwrite the offered drawing',
  async () => {
    // Two slots exist for this case alone. With one, the padel work wrote
    // straight over the tennis drawing that was still being offered.
    const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
    await drawReal(page);
    await goTo(page, '?court=padel');
    await drawReal(page);
    await goTo(page, '?court=padel');
    const both = await slots(page);
    const courts = [both.main, both.held].filter(Boolean);
    assert(courts.includes('tennis_singles'),
      `the offered tennis drawing must survive, slots: ${JSON.stringify(both)}`);
    await ctx.close();
  });

// The offer is shown 2s after a restore, so the message about the board that
// just landed is read first rather than replaced a frame later.
const OFFER_DELAY = 2600;

// Tap the offer, and answer the confirm step if the board has been drawn on.
async function takeOffer(page) {
  await page.click('#toast-cta-btn');
  await page.waitForTimeout(500);
  if (/Replace what you have drawn/i.test(await bodyText(page))) {
    await page.click('#toast-cta-btn');
    await page.waitForTimeout(700);
  }
}

test('the second drawing is offered after a restore, not just stored', async () => {
  // Reported: draw on tennis, open ?court=padel, draw on padel, reload. Padel
  // came back and tennis was still stored, but nothing offered it and nothing
  // protected it — so the next reload overwrote it.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);                       // tennis
  await goTo(page, '?court=padel');
  await drawReal(page);                       // padel
  await goTo(page, '?court=padel');

  assert(await courtNow(page) === 'padel', `padel is restored, got ${await courtNow(page)}`);
  assert(await objectCount(page) === 1, 'with its drawing');
  await page.waitForTimeout(OFFER_DELAY);
  assert(/Your last drawing is still here/i.test(await bodyText(page)),
    'and the tennis drawing is offered rather than silently held');
  await ctx.close();
});

test('and it survives the reload that used to overwrite it', async () => {
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);
  await goTo(page, '?court=padel');
  await page.waitForTimeout(OFFER_DELAY);
  await goTo(page, '?court=padel');            // the reload that lost it
  const kept = await slots(page);
  assert([kept.main, kept.held].includes('tennis_singles'),
    `tennis must still be stored, slots: ${JSON.stringify(kept)}`);
  await ctx.close();
});

test('and the second drawing really opens again', async () => {
  // Stored is not enough: the point is being able to get back to it.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);
  await goTo(page, '?court=padel');
  await page.waitForTimeout(OFFER_DELAY);
  await takeOffer(page);
  assert(await courtNow(page) === 'tennis_singles',
    `the tennis drawing opens, got ${await courtNow(page)}`);
  assert(await objectCount(page) === 1, 'with its drawing on it');
  await ctx.close();
});

test('after Replace, the board it replaced is offered as promised', async () => {
  // Reported: the message says the board is kept and can be brought back the
  // same way, and then nothing ever offered it.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);
  await page.click('#toast-cta-btn');          // the offer
  await page.waitForTimeout(600);
  await page.click('#toast-cta-btn');          // Replace it
  await page.waitForTimeout(700);
  assert(await courtNow(page) === 'tennis_singles', 'the earlier drawing is back');
  await page.waitForTimeout(OFFER_DELAY);
  assert(/Your last drawing is still here/i.test(await bodyText(page)),
    'and the padel board is offered, which is what the message promised');
  await ctx.close();
});

test('and that board really opens, instead of being deleted unseen', async () => {
  // Reported: open the plain app afterwards and the padel drawing is gone,
  // having never been offered.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);
  await page.click('#toast-cta-btn');
  await page.waitForTimeout(600);
  await page.click('#toast-cta-btn');          // Replace it
  await page.waitForTimeout(700);
  await page.waitForTimeout(OFFER_DELAY);
  await goTo(page, '');                        // the plain app
  const kept = await slots(page);
  assert([kept.main, kept.held].includes('padel'),
    `the padel drawing must still exist, slots: ${JSON.stringify(kept)}`);
  await page.waitForTimeout(OFFER_DELAY);
  await takeOffer(page);
  assert(await courtNow(page) === 'padel',
    `and open, got ${await courtNow(page)}`);
  assert(await objectCount(page) === 1, 'with its drawing');
  await ctx.close();
});

test('a board that could not be saved is not said to be kept', async () => {
  // "This board is kept, and you can bring it back the same way" is a promise.
  // If storage is full or blocked the stash fails, and the message has to say
  // so instead of telling someone their work is safe when it is gone.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);
  await page.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (String(k).startsWith('courtdraw_board_draft')) throw new Error('quota exceeded');
      return real.call(this, k, v);
    };
  });
  await page.click('#toast-cta-btn');          // the offer
  await page.waitForTimeout(600);
  await page.click('#toast-cta-btn');          // Replace it
  await page.waitForTimeout(800);
  const txt = await bodyText(page);
  assert(!/the other board is kept/i.test(txt),
    `it must not promise what did not happen: ${txt.slice(0, 200)}`);
  assert(/could not be saved/i.test(txt), `and should say so: ${txt.slice(0, 200)}`);
  await ctx.close();
});

test('a drawing that disappears before the offer appears is not offered', async () => {
  // The offer is shown on a timer. If the drawing goes in between — another
  // tab, storage cleared — showing it anyway is an offer that cannot be kept.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);
  await goTo(page, '?court=padel');            // restores padel, schedules the offer
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    localStorage.removeItem('courtdraw_board_draft');
    localStorage.removeItem('courtdraw_board_draft_held');
  });
  await page.waitForTimeout(OFFER_DELAY);
  const txt = await bodyText(page);
  assert(!/Your last drawing is still here/i.test(txt),
    `nothing should be offered: ${txt.slice(0, 200)}`);
  await ctx.close();
});

test('cancelling checkout returns the board they were drawing on', async () => {
  // The return URL carries no court, so state.courtId is the free court. The
  // court-first rule then handed back the older tennis board to someone who
  // had drawn on padel and gone to checkout. When the checkout was cancelled
  // the newest drawing wins and the court is not consulted.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);                        // tennis, older
  await goTo(page, '?court=padel');
  await drawReal(page);                        // padel, newer — the board they left
  await goTo(page, '?checkout_cancelled=1');   // the real return URL: no court
  assert(await courtNow(page) === 'padel',
    `they were on padel, got ${await courtNow(page)}`);
  assert(await objectCount(page) === 1, 'with its drawing');
  assert(/No charge was made/i.test(await bodyText(page)), 'and are told nothing was taken');
  await ctx.close();
});

test('and the other drawing is held through that load, not spent', async () => {
  // Suppressing the offer over the no-charge message also suppressed the
  // protection, so the autosave took the unprotected slot on the way out:
  // the drawing was gone and had never been offered.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);                        // tennis
  await goTo(page, '?court=padel');
  await drawReal(page);                        // padel
  await goTo(page, '?court=padel&checkout_cancelled=1');
  await page.waitForTimeout(OFFER_DELAY);
  assert(!/Your last drawing is still here/i.test(await bodyText(page)),
    'still nothing on top of the no-charge message');

  // On the plain app the free court is tennis, so the held drawing is not
  // merely still there: it is the one restored. Under the bug the autosave
  // had already written padel over it, and this landed on padel instead.
  await goTo(page, '');
  assert(await courtNow(page) === 'tennis_singles',
    `the tennis drawing must survive and come back, got ${await courtNow(page)}`
    + ` (slots: ${JSON.stringify(await slots(page))})`);
  assert(await objectCount(page) === 1, 'with its drawing');
  await ctx.close();
});

test('a drawing for this court wins even when it is not the newest', async () => {
  // Both slots are searched. Picking the newest alone is what left this
  // court's own work stored and unoffered.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);                        // tennis, older
  await goTo(page, '?court=padel');
  await drawReal(page);                        // padel, newer
  await goTo(page, '');                        // plain app: the free court is tennis
  assert(await courtNow(page) === 'tennis_singles',
    `the tennis drawing wins on the tennis court, got ${await courtNow(page)}`);
  assert(await objectCount(page) === 1, 'with its drawing');
  await ctx.close();
});

test('no offer is put on top of the no-charge message', async () => {
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await drawReal(page);
  await goTo(page, '?checkout_cancelled=1');
  await page.waitForTimeout(OFFER_DELAY);
  const txt = await bodyText(page);
  assert(!/Your last drawing is still here/i.test(txt),
    `the no-charge message must stand alone: ${txt.slice(0, 200)}`);
  // And the other drawing is not lost for having gone unoffered.
  const kept = await slots(page);
  assert(kept.main || kept.held, `the other drawing is still held: ${JSON.stringify(kept)}`);
  await ctx.close();
});

test('without a court link the drawing decides, as it always has', async () => {
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '');
  assert(await objectCount(page) === 1, 'restored by itself');
  await ctx.close();
});

test('a cancelled checkout restores even with a court link', async () => {
  // Coming back from Stripe is not someone asking for a sport.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel&checkout_cancelled=1');
  assert(await courtNow(page) === 'tennis_singles',
    `the board wins here, got ${await courtNow(page)}`);
  assert(/No charge was made/i.test(await bodyText(page)), 'and they are reassured');
  await ctx.close();
});

test('a court link nobody can resolve does not hold a drawing hostage', async () => {
  // ?court=rounders falls back to a real court, so the link asked for nothing.
  // The comparison is against the court actually on screen for this reason:
  // against the raw parameter, a typo would turn a restore into an offer.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=rounders');
  assert(await objectCount(page) === 1,
    `the drawing should just come back, got ${await objectCount(page)} objects`);
  await ctx.close();
});

test('an expired drawing is not offered', async () => {
  // The 24-hour limit still applies to both slots.
  const { ctx, page } = await open('', { signedIn: true, account: { plan: 'pro' } });
  await drawReal(page);
  await goTo(page, '?court=padel');
  await page.evaluate(([m, h]) => {
    for (const k of [m, h]) {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const d = JSON.parse(raw);
      d.ts = Date.now() - 25 * 60 * 60 * 1000;
      localStorage.setItem(k, JSON.stringify(d));
    }
  }, [MAIN_KEY, HELD_KEY]);
  await goTo(page, '?court=padel');
  assert(!/Restore your last drawing/i.test(await bodyText(page)),
    'nothing day-old is offered');
  assert((await slots(page)).main === null, 'and the stale slot is cleared');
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

// ---------------------------------------------------------------------------
// The paywall sign-in screen on phones. Every assertion here is about what is
// really on screen: the bug was an element with hidden="" that a display rule
// kept visible, so checking the hidden property would have passed throughout.
// ---------------------------------------------------------------------------

// Open the paywall and get to the sign-in step, signed out.
//
// The plan list is scrolled to the bottom first, because that is how someone
// reaches the yearly plans: the panel then replaced the list without resetting
// the scroll, and opened part-way down. Opening it on an untouched list proves
// nothing about that.
async function openSignIn(page) {
  await page.evaluate(() => {
    document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
    openPaywall('pro');
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const b = document.querySelector('#modal-paywall .modal-body');
    if (b) b.scrollTop = b.scrollHeight;
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => startCheckout('proMonthly'));
  await page.waitForTimeout(600);
}

const shown = (page, sel) => page.locator(sel).isVisible();

test('a normal browser is offered Google, the or line and the email form', async () => {
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await openSignIn(page);
  assert(await shown(page, '#paywall-google-btn'), 'the Google button should be there');
  assert(await shown(page, '#paywall-signin-or'), 'and the or line');
  assert(await shown(page, '#paywall-email-form'), 'and the email form');
  assert(!await shown(page, '#paywall-inapp-note'), 'with no in-app note');
  await ctx.close();
});

test('and is never shown the dead "Open in your browser" link again', async () => {
  // It was a same-origin link to /login.html, so in Safari it was a visible
  // button that did not reliably do anything at all.
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await openSignIn(page);
  const txt = await bodyText(page);
  assert(!/Open in your browser/i.test(txt), 'the link text must be gone');
  assert(await page.locator('.pw-open-browser').count() === 0, 'and the element with it');
  await ctx.close();
});

for (const name of ['instagram', 'facebook']) {
  test(`the ${name} browser is not offered a Google button that cannot work`, async () => {
    const { ctx, page } = await open('', { ua: UA[name], width: 390 });
    await openSignIn(page);
    assert(!await shown(page, '#paywall-google-btn'),
      'the Google button must not be visible: its popup cannot open here');
    assert(!await shown(page, '#paywall-signin-or'),
      'and the or line goes with it, there being nothing to choose');
    assert(await shown(page, '#paywall-email-form'), 'the email form is the way in');
    assert(await shown(page, '#paywall-inapp-note'), 'and one line says what to do instead');
    assert(/Open courtdraw\.app in Safari or Chrome/i.test(await bodyText(page)),
      'with the app named, since a link cannot reliably leave this browser');
    await ctx.close();
  });

  test(`and the ${name} browser sees the email form first`, async () => {
    const { ctx, page } = await open('', { ua: UA[name], width: 390 });
    await openSignIn(page);
    const formFirst = await page.evaluate(() => {
      const f = document.getElementById('paywall-email-form');
      const g = document.getElementById('paywall-google-btn');
      return !!(f && g && (f.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    assert(formFirst, 'the form should come before the hidden Google button');
    await ctx.close();
  });
}

for (const width of [320, 390, 430]) {
  test(`the sign-in panel lines up on one edge at ${width}px`, async () => {
    const { ctx, page } = await open('', { ua: UA.safari, width });
    await openSignIn(page);
    const edges = await page.evaluate(() => {
      const x = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return r.width ? Math.round(r.left) : null;
      };
      return {
        google: x('#paywall-google-btn'),
        email:  x('#paywall-email'),
        submit: x('#paywall-email-btn'),
        or:     x('#paywall-signin-or'),
        sub:    x('#paywall-signin-sub'),
      };
    });
    for (const [k, v] of Object.entries(edges)) assert(v !== null, `${k} was not measured`);
    // The Google button carries its own 16px inset and everything else used to
    // sit 16px inside it. They share one edge now.
    for (const k of ['email', 'submit', 'or', 'sub']) {
      assert(Math.abs(edges[k] - edges.google) <= 1,
        `${k} is at ${edges[k]} but the Google button is at ${edges.google}`
        + ` (all: ${JSON.stringify(edges)})`);
    }
    await ctx.close();
  });
}

test('the sign-in panel opens at the top on a short, wide screen', async () => {
  // 765x470 is an iPhone on its side. The panel is taller than the sheet
  // there, and it opened part-way down: "One step first" was cut off above
  // and the sign-in link cut off below, with nothing to say there was more.
  const { ctx, page } = await open('', { ua: UA.safari });
  await page.setViewportSize({ width: 765, height: 470 });
  await openSignIn(page);
  const view = await page.evaluate(() => {
    const body  = document.querySelector('#modal-paywall .modal-body');
    const title = document.querySelector('#paywall-signin .pw-signin-title');
    const tb = title.getBoundingClientRect(), bb = body.getBoundingClientRect();
    return {
      scrollTop: body.scrollTop,
      titleFullyInside: tb.top >= bb.top - 1 && tb.bottom <= bb.bottom + 1,
      overflows: body.scrollHeight - body.clientHeight > 8,
      hint: document.querySelector('#modal-paywall .modal-sheet').classList.contains('has-more'),
    };
  });
  assert(view.scrollTop === 0, `the panel must open at the top, not at ${view.scrollTop}`);
  assert(view.titleFullyInside, '"One step first" must be fully visible');
  // The point of the hint is that it appears exactly when something is hidden.
  assert(view.hint === view.overflows,
    `the scroll hint should be ${view.overflows ? 'shown' : 'hidden'} here`);
  await ctx.close();
});

test('a sign-in message is on screen, not below the fold', async () => {
  // 390x600 is what Safari leaves of an iPhone screen between its own bars.
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await page.setViewportSize({ width: 390, height: 600 });
  await openSignIn(page);
  await page.evaluate(() => paywallSetError('Google did not open. Tap again, or use your email.'));
  await page.waitForTimeout(300);
  const v = await page.evaluate(() => {
    const r = document.getElementById('paywall-signin-error').getBoundingClientRect();
    const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const sheet = document.querySelector('#modal-paywall .modal-sheet').getBoundingClientRect();
    return { inside: r.top >= sheet.top && r.bottom <= Math.min(sheet.bottom, innerHeight),
             onTop: !!el && el.id === 'paywall-signin-error', r: [r.top, r.bottom] };
  });
  assert(v.inside && v.onTop, `the message must be visible: ${JSON.stringify(v)}`);
  await ctx.close();
});

test('the sign that there is more is words, over the sheet\u2019s own colour', async () => {
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await page.setViewportSize({ width: 765, height: 470 });
  await openSignIn(page);
  await page.waitForTimeout(400);
  const c = await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('#modal-paywall .modal-sheet'), '::after');
    return { content: cs.content, opacity: cs.opacity };
  });
  assert(/More below/.test(c.content) && c.opacity === '1', `got ${JSON.stringify(c)}`);
  await ctx.close();
});

test('and everything below the fold can be reached', async () => {
  const { ctx, page } = await open('', { ua: UA.safari });
  await page.setViewportSize({ width: 765, height: 470 });
  await openSignIn(page);
  await page.evaluate(() => {
    const b = document.querySelector('#modal-paywall .modal-body');
    b.scrollTop = b.scrollHeight;
  });
  await page.waitForTimeout(250);
  assert(await shown(page, '#paywall-mode-toggle'),
    '"Already have an account? Sign in" must be reachable');
  const gone = await page.evaluate(() =>
    !document.querySelector('#modal-paywall .modal-sheet').classList.contains('has-more'));
  assert(gone, 'and the fade goes once there is nothing more below');
  await ctx.close();
});

test('the trial terms name the plan and its price separately', async () => {
  // "7-day free Pro, monthly trial" came from pasting the plan label into the
  // sentence, and read as though the trial were monthly.
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await openSignIn(page);
  const sub = await page.locator('#paywall-signin-sub').innerText();
  assert(/7-day free Pro trial/.test(sub), `expected "7-day free Pro trial", got: ${sub}`);
  assert(/then \u20ac6 every month/.test(sub), `expected the monthly price, got: ${sub}`);
  assert(!/Pro, monthly trial/.test(sub), 'the old wording must be gone');
  await ctx.close();
});

for (const [plan, want] of [['proYearly', '\u20ac49 every year'], ['club', '\u20ac99 every year']]) {
  test(`and ${plan} is quoted at ${want}`, async () => {
    const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
    await page.evaluate((p) => {
      document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
      openPaywall('pro');
      startCheckout(p);
    }, plan);
    await page.waitForTimeout(700);
    const sub = await page.locator('#paywall-signin-sub').innerText();
    const name = plan === 'club' ? 'Club' : 'Pro';
    assert(new RegExp(`7-day free ${name} trial`).test(sub), `expected the ${name} trial, got: ${sub}`);
    assert(sub.includes(`then ${want}`), `expected "then ${want}", got: ${sub}`);
    await ctx.close();
  });
}

test('the Terms and Privacy links are readable on the sheet', async () => {
  // They were the browser's default link blue on navy, dimmed further by the
  // parent's opacity. Measured, not eyeballed: 4.5:1 is the normal-text bar.
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await openSignIn(page);
  const ratio = await page.evaluate(() => {
    const a = document.querySelector('.pw-signin-legal a');
    const lum = (c) => {
      const [r, g, b] = c.map(v => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const parse = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
    // The sheet's own background, walking up past transparent ancestors.
    let bgEl = a, bg = null;
    while (bgEl) {
      const c = getComputedStyle(bgEl).backgroundColor;
      if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) { bg = parse(c); break; }
      bgEl = bgEl.parentElement;
    }
    const fg = parse(getComputedStyle(a).color);
    // Opacity anywhere above the link blends it toward the background.
    let op = 1, el = a;
    while (el) { op *= parseFloat(getComputedStyle(el).opacity || '1'); el = el.parentElement; }
    const blended = fg.map((v, i) => v * op + bg[i] * (1 - op));
    const L1 = lum(blended), L2 = lum(bg);
    return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  });
  assert(ratio >= 4.5, `the Terms link is at ${ratio.toFixed(2)}:1, below 4.5:1`);
  await ctx.close();
});

test('a failed Google sign-in keeps the board, the plan and the page', async () => {
  // The old fallback navigated to /login.html to offer the same popup that had
  // just failed, destroying the drawing — the one thing this panel exists for.
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await drawReal(page);
  const urlBefore = page.url();
  await page.evaluate(() => { window.__signInWithGoogleInline = async () => 'failed'; });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(2000);   // longer than the old 1200ms redirect timer

  assert(page.url() === urlBefore, `it must not navigate, went to ${page.url()}`);
  assert(await objectCount(page) === 1, 'the drawing must still be on the board');
  assert(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout'))
    === 'proMonthly', 'and the chosen plan must survive');
  assert(await shown(page, '#paywall-email-form'), 'the email form is still offered');
  const txt = await bodyText(page);
  assert(/use your email/i.test(txt), `and they are pointed at it: ${txt.slice(0, 160)}`);
  assert(!/sign-in page/i.test(txt), 'with no promise of a page it will not open');
  await ctx.close();
});

test('login.html offers Google in a normal browser', async () => {
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await page.goto(`${base}/login.html`, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  assert(await shown(page, '#google-btn'), 'the Google button should be there');
  assert(!await shown(page, '#inapp-note'), 'with no in-app note');
  await ctx.close();
});

for (const name of ['instagram', 'facebook']) {
  test(`login.html hides Google in the ${name} browser`, async () => {
    const { ctx, page } = await open('', { ua: UA[name], width: 390 });
    await page.goto(`${base}/login.html`, { waitUntil: 'load' });
    await page.waitForTimeout(700);
    assert(!await shown(page, '#google-btn'), 'the Google button must not be visible');
    assert(!await shown(page, '#google-divider'), 'nor the or line above it');
    assert(await shown(page, '#inapp-note'), 'and the same line is shown');
    // The second divider separates the form from "Continue without account",
    // which still works, so it must survive.
    assert(/Continue without account/i.test(await bodyText(page)),
      'the guest route stays offered');
    await ctx.close();
  });

  test(`join-club.html hides Google in the ${name} browser`, async () => {
    const { ctx, page } = await open('', { ua: UA[name], width: 390 });
    await page.goto(`${base}/join-club.html?c=ABC123`, { waitUntil: 'load' });
    await page.waitForTimeout(700);
    // The invite card stays display:none until the club lookup resolves, which
    // needs Firestore. Reveal it as the real page does, then judge the button
    // and the note the way a person would: by what is on screen.
    await page.evaluate(() => {
      const c = document.getElementById('join-card');
      if (c) c.style.display = '';
    });
    await page.waitForTimeout(200);
    assert(!await shown(page, '#join-btn'),
      'the "Join with Google" button must not be visible: its popup cannot open here');
    assert(await shown(page, '#join-inapp-note'), 'and the same line is shown');
    assert(/Open courtdraw\.app in Safari or Chrome/i.test(await bodyText(page)),
      'with the app named');
    // The email route beside it is what they use instead, so it has to stay.
    assert(await shown(page, '#email-signin-link'), 'the email route stays offered');
    await ctx.close();
  });
}

// ---------------------------------------------------------------------------
// A first Google sign-in used to leave users/{uid} holding a username and
// nothing else: no email, so webhook.js skipped every notice about the
// subscription, silently, and no welcome mail was ever sent.
// ---------------------------------------------------------------------------

const userWrites = (p) => p.evaluate(() =>
  (globalThis.__probe.writes || []).filter(w => w.col === 'users').map(w => w.data));

test('a first Google sign-in gets the same record an email account gets', async () => {
  const { ctx, page, mails } = await open('', { noAccount: true, isNewUser: true });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(1500);

  const writes = await userWrites(page);
  const full = writes.find(w => 'plan' in w && 'email' in w);
  assert(full, `expected a complete record, got ${JSON.stringify(writes)}`);
  assert(full.email === 'coach@example.com', 'with the address Google gave');
  assert(full.plan === 'free', 'on the free plan');
  assert(full.stripeCustomerId === null, 'with no Stripe customer yet');
  assert(typeof full.createdAt === 'string' && full.createdAt, 'and a creation time');
  assert(mails.filter(m => m.template === 'welcome').length === 1,
    `exactly one welcome mail, got ${mails.length}`);
  await ctx.close();
});

test('and the record is written before checkout can start', async () => {
  // Stripe must not create a customer for an account with no address on file:
  // every later notice about that subscription would go nowhere. The write is
  // slower here than the app's own plan read, so anything that starts checkout
  // on its own would get there first.
  const { ctx, page } = await open('', { noAccount: true, isNewUser: true, writeMs: 1200 });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(3500);
  const wrote = page.__order.indexOf('recordWritten');
  const paid  = page.__order.indexOf('checkout');
  assert(wrote >= 0 && paid >= 0, `both must happen: ${page.__order.join(' → ')}`);
  assert(wrote < paid, `record first, then checkout: ${page.__order.join(' → ')}`);
  await ctx.close();
});

test('and the username is added to that record, not written before it', async () => {
  // set-username creates the document when there is none. Landing first, it
  // made a new account look like an existing one: no plan, no creation date
  // and no welcome mail.
  const { ctx, page, mails } = await open('', { noAccount: true, isNewUser: true, writeMs: 1200 });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(3500);
  const p = await page.evaluate(() => ({ a: globalThis.__probe.account,
    early: globalThis.__probe.usernameSetWithoutRecord }));
  assert(p.a.username, `a username must be generated, got ${JSON.stringify(p.a)}`);
  assert(p.early === false, 'and only once the record exists');
  assert(p.a.email && p.a.plan === 'free' && p.a.createdAt, `complete record, got ${JSON.stringify(p.a)}`);
  assert(mails.filter(m => m.template === 'welcome').length === 1, 'one welcome mail');
  await ctx.close();
});

test('and nothing starts early when Firebase announces the user first', async () => {
  const { ctx, page, mails } = await open('', { noAccount: true, isNewUser: true, popupReturnMs: 1000 });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(3500);
  const early = await page.evaluate(() => globalThis.__probe.usernameSetWithoutRecord);
  assert(early === false, 'the username must not create the document');
  assert(page.__order.indexOf('recordWritten') < page.__order.indexOf('checkout'),
    `record first: ${page.__order.join(' → ')}`);
  assert(mails.filter(m => m.template === 'welcome').length === 1, 'one welcome mail');
  await ctx.close();
});

test('an existing account keeps its plan and everything else', async () => {
  // Writing plan:'free' here would take Pro away from a paying customer who
  // happened to sign in with Google.
  const { ctx, page, mails } = await open('', {
    account: { email: 'coach@example.com', plan: 'club', stripeCustomerId: 'cus_9',
               clubId: 'club_1', username: 'coach_x', createdAt: '2020-01-01T00:00:00.000Z' },
  });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(1500);

  const writes = await userWrites(page);
  for (const w of writes) {
    for (const k of ['plan', 'stripeCustomerId', 'clubId', 'username', 'createdAt']) {
      assert(!(k in w), `${k} must never be rewritten, saw ${JSON.stringify(w)}`);
    }
  }
  assert(mails.filter(m => m.template === 'welcome').length === 0,
    'and no welcome mail for an account that already existed');
  await ctx.close();
});

test('an existing account with no email gets only the email added', async () => {
  const { ctx, page, mails } = await open('', {
    account: { plan: 'pro', stripeCustomerId: 'cus_7', username: 'coach_y' },
  });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(1500);

  const writes = await userWrites(page);
  const patch = writes.find(w => 'email' in w);
  assert(patch, `the email should be filled in, got ${JSON.stringify(writes)}`);
  assert(Object.keys(patch).length === 1,
    `and only the email, got ${JSON.stringify(patch)}`);
  assert(mails.filter(m => m.template === 'welcome').length === 0,
    'this is not a new account, so no welcome mail');
  await ctx.close();
});

test('sign_up fires exactly once on a Google sign-up', async () => {
  const { ctx, page } = await open('', { noAccount: true, isNewUser: true });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(1500);
  // The capture is {name, params}, not a positional array: filtering on e[1]
  // matched nothing and made the companion test below pass for no reason.
  const signUps = page.__ga.filter(e => e.name === 'sign_up');
  assert(signUps.length === 1,
    `expected 1 sign_up, got ${signUps.length}: ${JSON.stringify(signUps)}`);
  assert(signUps[0].params.method === 'google', 'reported as a Google sign-up');
  await ctx.close();
});

test('and not at all when an existing account signs in', async () => {
  const { ctx, page } = await open('', { account: { email: 'coach@example.com', plan: 'pro' } });
  await openSignIn(page);
  await page.click('#paywall-google-btn');
  await page.waitForTimeout(1500);
  const signUps = page.__ga.filter(e => e.name === 'sign_up');
  assert(signUps.length === 0, `expected no sign_up, got ${signUps.length}`);
  await ctx.close();
});

// Both ways of creating an account, taken all the way to Stripe and back.
//
// The record tests above stop at the record, which is how commit 3 first went
// in with a Google sign-up that wrote a perfect record and never opened
// checkout.
async function signUpAtPaywall(page, method) {
  if (method === 'google') return page.click('#paywall-google-btn');
  await page.fill('#paywall-email', 'coach@example.com');
  await page.fill('#paywall-password', 'password123');
  return page.click('#paywall-email-btn');
}

for (const method of ['google', 'email']) {
  test(`${method}: a new account reaches checkout, once`, async () => {
    const { ctx, page } = await open('', { noAccount: true, isNewUser: true, slowApiMs: 600 });
    await openSignIn(page);
    await signUpAtPaywall(page, method);
    await page.waitForTimeout(3000);
    assert(page.__reqs.length === 1, `expected 1 checkout, got ${page.__reqs.length}`);
    await ctx.close();
  });

  test(`${method}: coming back from Cancel does not reopen checkout`, async () => {
    const { ctx, page } = await open('', { noAccount: true, isNewUser: true, slowApiMs: 600 });
    await openSignIn(page);
    await signUpAtPaywall(page, method);
    await page.waitForTimeout(2500);
    const before = page.__reqs.length;
    assert(before === 1, `checkout must have opened first, got ${before}`);
    // Signed in now, and back from Stripe on a fresh page.
    await page.addInitScript(() => {
      globalThis.__probe.account = { email: 'coach@example.com', plan: 'free', username: 'coach_n' };
      globalThis.__probe.user = globalThis.__probe.mkUser();
    });
    await page.goto(`${base}/courtdraw-app.html?checkout_cancelled=1`, { waitUntil: 'load' });
    await page.waitForTimeout(3000);
    assert(page.__reqs.length === before,
      `Cancel must not send them back to Stripe, saw ${page.__reqs.length - before} more`);
    await ctx.close();
  });
}

// ---------------------------------------------------------------------------
// Google opening only on the second tap.
//
// handleGoogleSignin awaited setPersistence before signInWithPopup, so
// window.open ran in a later task than the tap and Safari refused it as
// unrequested. A tap before Firebase had finished starting waited as well.
// The second tap worked because both had settled by then.
//
// The stub models the browser's rule directly: the popup is refused if
// anything was awaited between the tap and the call.
// ---------------------------------------------------------------------------

// Mark the gesture, click, and see whether the popup was allowed to open.
async function tapGoogle(page, sel = '#paywall-google-btn') {
  await page.evaluate(() => {
    globalThis.__probe.tapOpen = true;
    globalThis.__probe.awaitedSinceTap = false;
  });
  await page.click(sel);
  await page.waitForTimeout(1200);
}

test('the first tap opens Google, with nothing awaited in between', async () => {
  const { ctx, page } = await open('', { noAccount: true, isNewUser: true });
  await openSignIn(page);
  await tapGoogle(page);
  const order = page.__order.join(',');
  assert(/popup/.test(order), `the popup must be reached: ${order}`);
  assert(!await page.evaluate(() => globalThis.__probe.awaitedSinceTap),
    'nothing may be awaited between the tap and the popup');
  const errs = page.__ga.filter(e => e.name === 'signin_error');
  assert(errs.length === 0, `the first tap must not fail: ${JSON.stringify(errs)}`);
  await ctx.close();
});

test('and still does on a slow connection, because the button waits instead', async () => {
  // Firebase start-up is what the first tap used to pay for. 4s, because
  // opening the paywall takes about 2s of its own: at 1.5s the wait would be
  // over before the panel appeared and the test would prove nothing.
  const { ctx, page } = await open('', { noAccount: true, isNewUser: true, slowAuthMs: 4000 });
  await openSignIn(page);
  const gated = await page.evaluate(() =>
    document.getElementById('paywall-google-btn').disabled);
  assert(gated, 'the button must hold while Firebase is still starting');
  await page.waitForTimeout(3000);
  assert(!await page.evaluate(() => document.getElementById('paywall-google-btn').disabled),
    'and come back once it is ready');
  await tapGoogle(page);
  assert(/popup/.test(page.__order.join(',')), 'then the first tap opens Google');
  const errs = page.__ga.filter(e => e.name === 'signin_error');
  assert(errs.length === 0, `with no error: ${JSON.stringify(errs)}`);
  await ctx.close();
});

test('the email form is never held back by that wait', async () => {
  const { ctx, page } = await open('', { noAccount: true, slowAuthMs: 4000 });
  await openSignIn(page);
  assert(await shown(page, '#paywall-email-form'), 'the form is there');
  assert(!await page.evaluate(() => document.getElementById('paywall-email-btn').disabled),
    'and usable while Google is still preparing');
  await ctx.close();
});

test('a blocked popup reports its real code, not a guess', async () => {
  // Every failure used to be reported as popup_blocked whatever happened.
  const { ctx, page } = await open('', { popupError: 'auth/network-request-failed' });
  await openSignIn(page);
  await tapGoogle(page);
  const errs = page.__ga.filter(e => e.name === 'signin_error');
  assert(errs.length === 1, `expected one signin_error, got ${errs.length}`);
  assert(errs[0].params.error === 'auth/network-request-failed',
    `the real code, got ${errs[0].params.error}`);
  assert(errs[0].params.method === 'google', 'with the method');
  assert(errs[0].params.page === 'app', 'and the page');
  for (const k of Object.keys(errs[0].params)) {
    assert(!/email|uid|message/i.test(k), `${k} must not be reported`);
  }
  await ctx.close();
});

test('and never tells anyone to allow pop-ups', async () => {
  const { ctx, page } = await open('', { popupError: 'auth/popup-blocked' });
  await openSignIn(page);
  await tapGoogle(page);
  const txt = await bodyText(page);
  assert(!/allow pop-?ups/i.test(txt), `no pop-up instructions: ${txt.slice(0, 200)}`);
  assert(/Tap again, or use your email/i.test(txt),
    `the honest message instead: ${txt.slice(0, 200)}`);
  await ctx.close();
});

test('login.html sets persistence on load, not on the tap', async () => {
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await page.goto(`${base}/login.html`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  const before = await page.evaluate(() => globalThis.__probe.persistenceCalls || 0);
  assert(before >= 1, 'persistence should already be set when the page settles');

  await page.evaluate(() => {
    globalThis.__probe.tapOpen = true;
    globalThis.__probe.awaitedSinceTap = false;
  });
  await page.click('#google-btn');
  await page.waitForTimeout(1200);
  assert(!await page.evaluate(() => globalThis.__probe.awaitedSinceTap),
    'and nothing may be awaited between the tap and the popup');
  assert(/popup/.test(page.__order.join(',')), 'so the first tap opens Google');
  await ctx.close();
});

test('opening login.html does not make a session-only sign-in permanent', async () => {
  // setPersistence moves the current session to the new store, and the box is
  // ticked by default. Applied to someone already signed in for this session
  // only, it would keep them signed in for good.
  const { ctx, page } = await open('', { signedIn: true });
  page.__order.length = 0;
  await page.goto(`${base}/login.html?next=${encodeURIComponent('/login.html#stay')}`,
    { waitUntil: 'load' });
  await page.waitForTimeout(900);
  assert(!page.__order.includes('setPersistence'),
    `an existing session must be left alone: ${page.__order.join(',')}`);
  await ctx.close();
});

test('and "Stay signed in" still chooses the persistence, both ways', async () => {
  const { ctx, page } = await open('', { ua: UA.safari, width: 390 });
  await page.goto(`${base}/login.html`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  assert(await page.evaluate(() => globalThis.__probe.lastPersistence) === 'local',
    'checked by default means it is remembered');

  await page.uncheck('#remember-me');
  await page.waitForTimeout(400);
  assert(await page.evaluate(() => globalThis.__probe.lastPersistence) === 'session',
    'unchecking it must switch to the session');

  await page.check('#remember-me');
  await page.waitForTimeout(400);
  assert(await page.evaluate(() => globalThis.__probe.lastPersistence) === 'local',
    'and checking it again must switch back');
  await ctx.close();
});

test('login.html reports the real code too', async () => {
  const { ctx, page } = await open('', { ua: UA.safari, width: 390, popupError: 'auth/popup-blocked' });
  await page.goto(`${base}/login.html`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.click('#google-btn');
  await page.waitForTimeout(1000);
  const errs = page.__ga.filter(e => e.name === 'signin_error');
  assert(errs.length === 1, `expected one signin_error, got ${errs.length}`);
  assert(errs[0].params.error === 'auth/popup-blocked', 'with the code Firebase gave');
  assert(errs[0].params.page === 'login', 'and the page it happened on');
  const txt = await bodyText(page);
  assert(!/allow pop-?ups/i.test(txt), 'and no pop-up instructions');
  await ctx.close();
});

// join-club.html creates accounts too, and has two buttons that do it.
for (const [card, url, before] of [
  ['invite', '/join-club.html?c=club_1', null],
  ['code',   '/join-club.html', p => p.fill('#code-input', 'ABC123')],
]) {
  const btn = card === 'invite' ? '#join-btn' : '#code-card .btn-accent';

  test(`join-club ${card}: a new Google account gets its record, one welcome and one sign_up`, async () => {
    const { ctx, page, mails } = await open('', { noAccount: true, isNewUser: true });
    await page.goto(base + url, { waitUntil: 'load' });
    if (before) await before(page);
    await page.click(btn);
    await page.waitForTimeout(1200);
    const full = (await userWrites(page)).find(w => 'plan' in w);
    assert(full && full.email === 'coach@example.com' && full.plan === 'free' && full.createdAt,
      `complete record, got ${JSON.stringify(full)}`);
    assert(mails.filter(m => m.template === 'welcome').length === 1, `one welcome, got ${mails.length}`);
    assert(page.__ga.filter(e => e.name === 'sign_up').length === 1, 'one sign_up');
    await ctx.close();
  });

  test(`join-club ${card}: closing Google's window is not called a failure`, async () => {
    const { ctx, page } = await open('', { popupError: 'auth/popup-closed-by-user' });
    await page.goto(base + url, { waitUntil: 'load' });
    if (before) await before(page);
    await page.click(btn);
    await page.waitForTimeout(800);
    assert(!/did not open/i.test(await bodyText(page)), 'they closed it themselves');
    assert(await page.isEnabled(btn), 'and can try again');
    await ctx.close();
  });

  test(`join-club ${card}: a club that cannot be joined is not reported as a sign-in error`, async () => {
    const { ctx, page } = await open('', {});
    await ctx.route('**/.netlify/functions/join-*', r => r.fulfill({ status: 404,
      contentType: 'application/json', body: '{"error":"No such club"}' }));
    await page.goto(base + url, { waitUntil: 'load' });
    if (before) await before(page);
    await page.click(btn);
    await page.waitForTimeout(1000);
    assert(/No such club/.test(await bodyText(page)), 'the real reason is shown');
    assert(page.__ga.filter(e => e.name === 'signin_error').length === 0, 'and not sent as signin_error');
    await ctx.close();
  });
}

test('the code card has the email route its message points to', async () => {
  const { ctx, page } = await open('', { ua: UA.instagram, width: 390 });
  await page.goto(`${base}/join-club.html`, { waitUntil: 'load' });
  assert(await page.isVisible('#code-email-link'), 'the link must be on screen');
  await page.click('#code-email-link');
  await page.waitForURL(u => u.pathname === '/login.html', { timeout: 5000 });
  assert(new URL(page.url()).searchParams.get('next') === '/join-club.html', 'and come back here');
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
// Port 0: the OS picks a free one. A fixed port meant a leftover server from
// an earlier run bound it first, and every test then failed on EADDRINUSE —
// which reads as "the code is broken" when nothing has been exercised at all.
await new Promise(r => server.listen(0, '127.0.0.1', r));
base = `http://127.0.0.1:${server.address().port}`;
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
