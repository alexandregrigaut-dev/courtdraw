// The "Add to Home Screen" banner must never sit on top of a modal.
//
// On every iPhone it slid over the paywall about half a second after the page
// loaded and stayed there: the Club plan could not be tapped, and on the
// sign-in step it covered part of "Create account" and the links under it.
//
// Every tap here is a real touch at the element's own position, so a banner on
// top would take it.
//
// Run: node tests/install-banner.mjs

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

const same = (got, want, what) => assert(got === want, `${what}: ${got}`);
const MIME = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json',
               '.svg':'image/svg+xml', '.png':'image/png' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, name === '/' ? 'courtdraw-app.html' : name);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end(); return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// The banner's code lives in the script that loads Firebase, so that has to load.
const FIREBASE = `
const none = () => ({});
export const initializeApp = none, getFirestore = none, doc = none, collection = none, arrayUnion = none;
export const getAuth = () => ({ currentUser: null, authStateReady: async () => {} });
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(null), 0); return () => {}; };
const later = async () => ({ exists: () => false, data: none, docs: [], forEach() {}, empty: true });
export const getDoc = later, getDocs = later, setDoc = later, deleteDoc = later;
export const signOut = later, signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 '
  + '(KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const BANNER = '#pwa-banner';
let base, browser;

async function open({ welcomed = true, told = true, width = 390, height = 844, visits = 0 } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height }, userAgent: IPHONE, hasTouch: true, isMobile: true, serviceWorkers: 'block',
  });
  await ctx.route(u => u.origin !== base, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r =>
    r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.addInitScript(([w, told, visits]) => {
    if (visits && !localStorage.getItem('cd_visit_count')) localStorage.setItem('cd_visit_count', visits);
    // The note for returning coaches waits 5 seconds. Here one.
    const wait = window.setTimeout; window.setTimeout = (f, ms, ...x) => wait(f, ms === 5000 ? 1000 : ms, ...x);
    // Cookies answered already: until then the banner waits (tests/cookie-choice.mjs).
    localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }));
    if (told) localStorage.setItem('cd_guest_note', '1');   // the note after a guest's first save
    if (!w) return;
    localStorage.setItem('cd_welcomed', '1');
    // They chose a court before, so the court picker does not open first.
    localStorage.setItem('courtdraw_free_court', 'padel');
  }, [welcomed, told, visits]);
  const page = await ctx.newPage();
  await page.goto(`${base}/courtdraw-app.html`);
  await page.waitForFunction(() => typeof window.__signInWithGoogleInline === 'function');
  return page;
}
const shown = (page) => page.locator(BANNER).isVisible();
const save = (page) => page.evaluate(() => { document.getElementById('tactic-name-input').value = 'A play'; saveTactic(); });
const waitShown = async (page) => { await save(page); await inView(page); };
const inView = (page) => page.waitForFunction(() => {
  const r = document.getElementById('pwa-banner').getBoundingClientRect();
  return r.height > 0 && r.bottom <= innerHeight + 1;
}, null, { timeout: 4000 });

/** Touch the middle of an element, and say what was really under the finger. */
async function tap(page, sel) {
  const el = page.locator(sel).first();
  await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox();
  assert(b, `${sel} is not on screen`);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const hit = await page.evaluate(([x, y, sel]) => {
    const e = document.elementFromPoint(x, y);
    return { ok: !!e?.closest(sel), what: e ? (e.id || e.className || e.tagName) : 'nothing' };
  }, [x, y, sel]);
  assert(hit.ok, `a tap on ${sel} lands on "${hit.what}" instead`);
  await page.touchscreen.tap(x, y);
}
const openPaywallNow = (page) => page.evaluate(() => {
  state.isPro = false; state.isClub = false; window.__currentUser = null;
  openModal('modal-paywall');
});
/** Any part of the backdrop that is not the sheet, near the top of the screen. */
const tapOutside = (page) => page.touchscreen.tap(195, 12);

test('nobody gets it while they draw, on the first visit or the next', async () => {
  const page = await open();
  for (let visit = 1; visit < 3; visit++) {
    await page.waitForTimeout(1500);
    assert(!await shown(page), `visit ${visit}: the banner lies over the board`);
    await page.touchscreen.tap(195, 400);
    await page.waitForTimeout(900);
    assert(!await shown(page), `visit ${visit}: it came with the first touch`);
    if (visit === 1) { await page.reload(); await page.waitForFunction(() => typeof window.__signInWithGoogleInline === 'function'); }
  }
});

// The note for returning coaches, on the second and third visit.
const NOTE = '#return-visitor-banner';
const note = page => page.evaluate(() => ({ on: document.querySelector('#return-visitor-banner').classList.contains('visible'), says: document.getElementById('rv-message').textContent, used: !!localStorage.getItem('cd_return_prompt_shown') }));
const noteComes = page => page.waitForSelector(NOTE + '.visible', { timeout: 9000 });
const others = page => page.evaluate(() => ['#toast.show', '#export-share-banner.show', '#pwa-banner.visible', '.modal-backdrop.open'].filter(q => document.querySelector(q)).join());
const touchBoard = async page => { await page.waitForSelector('.player-token'); await page.touchscreen.tap(195, 400); };

test('a returning coach: an untouched board gets the note after 5 seconds, a first visit does not', async () => {
  const page = await open({ visits: 1 });
  assert(!(await note(page)).on, 'too early'); await noteComes(page);
  const n = await note(page); assert(n.used && n.says === 'Your first 3 plays are free to save.', JSON.stringify(n)); assert(!await page.locator(NOTE + ' .rv-cta').isVisible(), 'it sells before anything is saved');
  for (const q of ['#court-name-chip', '#btn-pro-library']) assert(await page.evaluate(q => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) && r.bottom <= document.getElementById('return-visitor-banner').getBoundingClientRect().top + 1; }, q), `${q} is covered`);
  await tap(page, NOTE + ' .rv-dismiss'); assert(!(await note(page)).on, 'its X');
  const first = await open(); await first.waitForTimeout(1800); assert(!(await note(first)).on, 'on the first visit');
});

test('a reload, or the way over another page of ours, is still the same visit; an hour later is the next one', async () => {
  const page = await open(); for (let i = 0; i < 3; i++) { await page.reload(); await page.waitForTimeout(1900); assert(!(await note(page)).on, `after reload ${i + 1}`); }
  same(await page.evaluate(() => localStorage.getItem('cd_visit_count')), '1', 'visits'); await page.evaluate(() => localStorage.setItem('cd_visit_at', Date.now() - 3600000)); await page.reload(); await noteComes(page);
});

test('a returning coach who has begun and saves nothing sees no note, and it is not used up', async () => {
  const page = await open({ visits: 1 }); await touchBoard(page); await page.waitForTimeout(2500);
  const n = await note(page); assert(!n.on && !n.used, JSON.stringify(n));
});

test('a returning coach who has begun gets the note after the next save, alone, once, and before the install banner', async () => {
  const page = await open({ visits: 1 }); await touchBoard(page); await page.waitForTimeout(1300);
  await page.evaluate(() => { window.together = []; new MutationObserver(() => {
    const on = ['#return-visitor-banner.visible', '#toast.show.upgrade-toast', '#export-share-banner.show', '#pwa-banner.visible'].filter(q => document.querySelector(q)); if (on.length > 1) together.push(on.join(' + '));
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); });
  await save(page); await page.waitForTimeout(2000); assert(!(await note(page)).on, 'over the word about the save');
  await noteComes(page); const n = await note(page), o = await others(page);
  assert(n.used && /^You've saved 1 of your 3 free plays — unlock unlimited with a 7-day free trial\.$/.test(n.says) && !o, `${JSON.stringify(n)} with ${o}`);
  await touchBoard(page); await page.waitForTimeout(300); assert((await note(page)).on, 'a touch on the board closes it');
  await save(page); await page.waitForTimeout(2000); assert(!await shown(page), 'the install banner came as well');
  await tap(page, NOTE + ' .rv-dismiss'); await page.waitForTimeout(3500);
  await save(page); await page.waitForTimeout(2600); assert(!(await note(page)).on, 'a second time');
  assert(!(await page.evaluate(() => together.join())), await page.evaluate(() => together.join()));
});

test('the note waits for the hand, and for the note about the account', async () => {
  const page = await open({ visits: 1, told: false }); await touchBoard(page); await save(page);
  await page.waitForSelector('#toast.show.upgrade-toast'); await page.waitForTimeout(1500); assert(!(await note(page)).on, 'together with the other note');
  await page.mouse.move(195, 400); await page.mouse.down(); await page.evaluate(() => document.getElementById('toast-dismiss-btn').onclick());
  await page.waitForTimeout(1200); assert(!(await note(page)).on, 'under the hand'); await page.mouse.up(); await noteComes(page);
});

test('after the third save the note speaks of the limit, and the word about sharing waits until it is closed', async () => {
  const page = await open({ visits: 1 }); await touchBoard(page);
  await page.evaluate(() => { for (const n of [1, 2]) state.savedTactics.push({ id: 'x' + n, name: 'x', courtId: 'padel', objects: [], tokens: [], ts: n }); });
  await save(page); await noteComes(page); assert(/^You've hit your 3-play limit\. Go unlimited with a 7-day free trial\.$/.test((await note(page)).says), (await note(page)).says);
  await page.waitForTimeout(3000); assert(!await others(page), `with ${await others(page)}`);
  await tap(page, NOTE + ' .rv-dismiss'); await page.waitForSelector('#toast.show.upgrade-toast', { timeout: 2000 });
});

test('Pro and Club never get the note', async () => {
  for (const plan of ['isPro', 'isClub']) for (const begun of [false, true]) {
    const page = await open({ visits: 1 }); await page.evaluate(p => { state[p] = true; }, plan);
    if (begun) { await touchBoard(page); await page.evaluate(() => window.dispatchEvent(new Event('cd-play-kept'))); }
    await page.waitForTimeout(2000); const n = await note(page); assert(!n.on && !n.used, `${plan}, begun ${begun}: ${JSON.stringify(n)}`);
  }
});

test('what the note promises is what the paywall offers', async () => {
  const page = await open(); const offer = await page.evaluate(() => [FREE_SAVES, document.querySelector('#modal-paywall .pw-cta-text').textContent, document.querySelector('#modal-paywall .pw-card-line').textContent, ...[...document.querySelectorAll('#modal-paywall [data-trial-terms]')].map(e => e.textContent)]);
  assert(offer[0] === 3 && /7-Day Free Trial/.test(offer[1]) && /€0 today, then €49 every year/.test(offer[2]) && offer.length === 4 && offer.slice(3).every(t => /^7 days free/.test(t)), offer.join(' | '));
});

test('it does not come when they have drawn on since the save, and comes after the next one', async () => {
  const page = await open();
  await save(page); await page.touchscreen.tap(195, 400);
  await page.waitForTimeout(2300);
  assert(!await shown(page), 'it came over a board in use');
  await save(page); await inView(page);
});

test('it comes after a play is saved, and goes when they draw on', async () => {
  const page = await open();
  await save(page); await inView(page);
  await page.touchscreen.tap(195, 330);
  await page.waitForTimeout(600);
  assert(!await shown(page), 'it stays over the board while they draw');
  await save(page); await inView(page);
});

test('it waits while another note is open, and comes with the next save or share', async () => {
  const page = await open({ told: false });
  await save(page); await page.waitForFunction(() => document.querySelector('#toast.show.upgrade-toast'));
  await page.waitForTimeout(1500); assert(!await shown(page), 'both at once after the first save');
  await page.evaluate(() => document.getElementById('toast').classList.remove('show')); await page.waitForTimeout(800); assert(!await shown(page), 'it came by itself');
  await save(page); await inView(page);
  await page.evaluate(() => showUpgradeToast('A note', 'Go', () => {}, 0)); await page.waitForTimeout(600); assert(!await shown(page), 'a later note comes on top of it');
});

test('it comes after a play is shared', async () => {
  const page = await open();
  const share = () => page.evaluate(() => { navigator.share = async () => {}; return sendShareLink('https://example.com/', 'x'); });
  await share(); await page.waitForFunction(() => document.querySelector('#toast.show.upgrade-toast'));   // the first share has a note of its own
  await page.evaluate(() => document.getElementById('toast').classList.remove('show'));
  await share(); await inView(page);
});

test('it goes away the moment the paywall opens, and Club can be tapped', async () => {
  const page = await open();
  await waitShown(page);
  await openPaywallNow(page);
  await page.waitForTimeout(50);
  assert(!await shown(page), 'the banner is still over the paywall');
  await tap(page, '#modal-paywall [onclick*="club"]');
  await page.locator('#paywall-signin').waitFor({ state: 'visible', timeout: 3000 });
  assert(!await shown(page), 'the banner came back on the sign-in step');
  await tap(page, '#paywall-email-form button[type="submit"]');
});

test('it does not arrive while the paywall is already open', async () => {
  const page = await open();
  await save(page);
  await openPaywallNow(page);               // before the banner's 0.6 s delay
  await page.waitForTimeout(1500);
  assert(!await shown(page), 'the banner slid in over an open paywall');
});

test('it comes back after the paywall closes', async () => {
  const page = await open();
  await save(page);
  await openPaywallNow(page);
  await page.waitForTimeout(1500);
  await tapOutside(page);
  await inView(page);
});

test('once dismissed it stays away, after a modal and after a reload', async () => {
  const page = await open();
  await waitShown(page);
  await tap(page, '#pwa-banner-close');
  await page.waitForTimeout(600);
  await openPaywallNow(page);
  await page.waitForTimeout(100);
  await tapOutside(page);
  await save(page);
  await page.waitForTimeout(1200);
  assert(!await shown(page), 'the banner came back after being dismissed');
  await page.reload();
  await page.waitForFunction(() => typeof window.__signInWithGoogleInline === 'function');
  await save(page);
  await page.waitForTimeout(1500);
  assert(!await shown(page), 'the banner came back after a reload');
});

test('the install steps open without the banner, and "Got it!" ends it', async () => {
  const page = await open();
  await waitShown(page);
  await tap(page, '#pwa-banner-install');
  await page.locator('#pwa-ios-modal').waitFor({ state: 'visible' });
  assert(!await shown(page), 'the banner is behind the install steps');
  await tap(page, '#pwa-ios-modal-close');
  await page.waitForTimeout(1000);
  assert(!await shown(page), 'the banner came back after "Got it!"');
});

test('every dialog in the app hides it, however it is closed', async () => {
  const page = await open();
  await waitShown(page);
  const ids = await page.evaluate(() =>
    [...document.querySelectorAll('.modal-backdrop, [role="dialog"]')].map(d => d.id));
  assert(ids.includes('modal-paywall') && ids.includes('community-library-modal') && ids.length > 10,
    `the list of dialogs looks wrong: ${ids}`);
  for (const id of ids) {
    const cls = id === 'pwa-ios-modal' ? 'visible' : 'open';
    await page.evaluate(([id, cls]) => document.getElementById(id).classList.add(cls), [id, cls]);
    await page.waitForTimeout(30);
    assert(!await shown(page), `the banner stays up over #${id}`);
    await page.evaluate(([id, cls]) => document.getElementById(id).classList.remove(cls), [id, cls]);
    await page.waitForTimeout(30);
    assert(await shown(page), `the banner did not come back after #${id}`);
  }
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
  let passed = 0;
  for (const { name, fn } of tests) {
    try { await fn(); passed++; console.log(`  ✓ ${name}`); }
    catch (e) { console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`); }
    for (const c of browser.contexts()) await c.close();
  }
  await browser.close(); server.close();
  console.log(`\n${passed}/${tests.length} passed`);
  process.exit(passed === tests.length ? 0 : 1);
})();
