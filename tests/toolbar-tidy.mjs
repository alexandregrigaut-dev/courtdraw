// A tidy toolbar: the court is chosen in one place, Share offers the video as well,
// the board fills the whole screen, and all buttons stand on one line.
//
// Chromium and WebKit, the pages from this folder, Firebase replaced by a stub.
//
// Run: node tests/toolbar-tidy.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, u.pathname === '/app' ? 'courtdraw-app.html' : decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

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
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);

let browser;
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1180], computer: [1440, 900], 'phone on its side': [750, 343] };
async function open(size, address, { still = false, js = true, choice = 'no', storage = {}, theme = 'dark', plan = '', before } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: still ? 'reduce' : 'no-preference', javaScriptEnabled: js });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice, at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'basketball_half', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  if (before) await before(ctx);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(BASE + address);
  if (address.startsWith('/app')) { await page.waitForFunction(() => document.querySelector('.player-token')); await page.evaluate(([t, p]) => { document.documentElement.setAttribute('data-theme', t); if (p) state[p] = true; }, [theme, plan]); }
  return { ctx, page };
}
const events = (page, name) => page.evaluate(n => (window.dataLayer || []).map(a => [...a]).filter(a => a[0] === 'event' && a[1] === n).map(a => a[2]), name);
Object.assign(SCREENS, { 'small phone on its side': [568, 320], 'iPad on its side': [1180, 820], 'large phone': [440, 860] });
const bars = page => page.evaluate(() => { if (innerWidth <= 900 || document.body.classList.contains('portrait-mode')) document.body.classList.add('pt-chrome-visible', 'ls-chrome-visible'); }).then(() => page.waitForTimeout(350));
Object.assign(SCREENS, { '375': [375, 667], '430': [430, 740], Duo: [951, 586], 'Duo upright': [586, 951] });
const BARS = ['smallest phone', '375', 'iPhone', '430', 'phone on its side', 'Duo', 'iPad', 'iPad on its side', 'computer'];
const show = (page, all) => bars(page).then(() => page.evaluate(all => { const t = document.getElementById('toolbar'); if (t.classList.contains('tb-expanded') !== all) toggleToolbarExpanded(); t.scrollLeft = 0; }, all));
const steps = (page, n) => page.evaluate(n => { state.phases = Array.from({ length: n }, () => ({ objects: [], tokens: structuredClone(state.tokenPositions) })); state.currentPhase = 0; updatePhaseUI(); syncCanvas(); }, n);
const isOpen = (page, id) => page.evaluate(id => document.getElementById(id)?.classList.contains('open') || false, id);
const full = page => page.evaluate(() => document.body.classList.contains('presentation-mode'));

// ── The court ──
test('the court is chosen with its name at the top, on every screen, and nowhere else', async () => {
  for (const size of BARS) { const { ctx, page } = await open(size, '/app?court=basketball_half'); await show(page, true);
    same(await page.evaluate(() => [...document.querySelectorAll('#toolbar button')].filter(b => /openCourtPicker/.test(b.getAttribute('onclick')) || /^courts?$/i.test(b.textContent.trim())).length), 0, `${size}: a second button`);
    const chip = page.locator('#court-name-chip'), b = await chip.boundingBox(); assert(b.x >= 0 && b.x + b.width <= SCREENS[size][0] && b.y >= -4 && b.width >= 80, `${size}: ${JSON.stringify(b)}`); assert(/Basketball/.test(await chip.textContent()), size);
    same(await page.evaluate(() => { const b = document.getElementById('court-name-chip'), r = b.getBoundingClientRect(), y = r.top + r.height / 2; return [-19, 0, 19].map(d => b === document.elementFromPoint(r.left + r.width / 2, y + d)); }), [true, true, true], `${size}: 40 px for a finger`);
    await chip.click(); assert(await isOpen(page, 'modal-court-picker'), `${size}: the courts do not open`); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});

// ── Share and the video ──
const catchLink = page => page.evaluate(() => { window.copied = []; Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied.push(t); } }, configurable: true }); });
test('with one step Share sends the link at once, as before', async () => {
  for (const size of ['iPhone', 'computer']) for (const plan of ['', 'isPro']) { const { ctx, page } = await open(size, '/app?court=basketball_half', { plan }); await show(page, false); await catchLink(page); await page.click('#btn-share'); await page.waitForFunction(() => window.copied.length); assert(!await isOpen(page, 'modal-share'), 'a window in between'); await ctx.close(); }
});
test('with two steps Share offers a link and a video', async () => {
  for (const size of ['smallest phone', 'iPhone', 'phone on its side', 'iPad', 'computer']) for (const theme of ['dark', 'light']) { const { ctx, page } = await open(size, '/app?court=basketball_half', { plan: 'isPro', theme }); await show(page, false); await steps(page, 2); await catchLink(page); await page.click('#btn-share');
    assert(await isOpen(page, 'modal-share'), 'no window'); const ways = page.locator('#modal-share .share-way'); same(await ways.evaluateAll(l => l.map(w => w.children[1].textContent)), ['Send a link', 'Save as a video'], 'the ways'); same(await page.locator('#modal-share .pro-mark:visible').count(), 0, 'a mark for who has Pro');
    for (const w of await ways.all()) { const b = await w.boundingBox(); assert(b.height >= 44 && b.x >= 0 && b.y >= 0 && b.x + b.width <= SCREENS[size][0] && b.y + b.height <= SCREENS[size][1], `${size}: ${JSON.stringify(b)}`); }
    same(await page.evaluate(() => window.copied.length), 0, 'sent before the choice'); await ways.first().click(); await page.waitForFunction(() => window.copied.length); const link = new URL(await page.evaluate(() => window.copied[0])); same(link.pathname, '/s', 'the link'); assert(!await isOpen(page, 'modal-share'), 'the window stays'); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
test('the video is the same clip as before', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { plan: 'isPro', choice: 'yes' }); await show(page, false); await steps(page, 2); await page.evaluate(() => { const real = exportClip; window.clips = 0; exportClip = () => { window.clips++; }; }); await page.click('#btn-share'); await page.locator('.share-way', { hasText: 'Save as a video' }).click();
  same([await page.evaluate(() => window.clips), await isOpen(page, 'modal-share')], [1, false], 'the clip'); same((await events(page, 'button_use')).map(e => e.button), ['share', 'clip'], 'what is counted'); await ctx.close();
});
test('without Pro both ways carry the mark and lead to Pro; the link of two steps is free', async () => {
  for (const [way, source, n, marks] of [['Send a link', 'step_3', 3, 2], ['Save as a video', 'feature:clip', 3, 2], ['Save as a video', 'feature:clip', 2, 1]]) { const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await show(page, false); await steps(page, n); await page.click('#btn-share'); same(await page.locator('#modal-share .pro-mark:visible').count(), marks, 'the marks');
    await page.locator('.share-way', { hasText: way }).click(); if (source === 'feature:clip') { same(await page.textContent('#fp-title'), 'Save Your Play as a Video', 'the preview'); await page.evaluate(() => skipFeaturePreview()); } same((await events(page, 'paywall_shown')).at(-1)?.source, source, 'the source'); await ctx.close(); }
});
test('Escape and the cross close the choice, and the focus goes back to Share', async () => {
  const { ctx, page } = await open('computer', '/app?court=basketball_half', { plan: 'isPro' }); await steps(page, 2);
  for (const close of [() => page.keyboard.press('Escape'), () => page.click('#modal-share .modal-close')]) { await page.focus('#btn-share'); await page.keyboard.press('Enter'); await page.waitForTimeout(80); same(await page.evaluate(() => document.querySelector('#modal-share [role=dialog]').getAttribute('aria-label')), 'Share this play', 'its name'); await close(); await page.waitForTimeout(80); same([await isOpen(page, 'modal-share'), await page.evaluate(() => document.activeElement.id)], [false, 'btn-share'], 'after it'); } await ctx.close();
});
test('on a court that is not theirs Share says so first, without a choice', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=ice_hockey'); await steps(page, 2); await page.evaluate(() => shareBoard()); same([await isOpen(page, 'modal-share'), await isOpen(page, 'modal-paywall')], [false, true], 'what opens'); await ctx.close();
});

// ── The whole screen ──
test('"Full screen" stands after Erase in the short bar, with that name everywhere', async () => {
  for (const size of BARS) { const { ctx, page } = await open(size, '/app?court=basketball_half'); await show(page, false); const b = page.locator('#btn-present');
    same(await b.evaluate(e => [e.previousElementSibling.dataset.tool, e.children[1].textContent, e.getAttribute('aria-label'), e.title]), ['eraser', 'Full screen', 'Full screen', 'Full screen'], size); assert((await b.boundingBox())?.width >= 44, `${size}: not there`); await ctx.close(); }
});
test('everybody may use it, also without an account, and no lock stands on it', async () => {
  for (const plan of ['', 'isPro', 'isClub']) for (const court of ['basketball_half', 'tennis_doubles']) { const { ctx, page } = await open('computer', '/app?court=' + court, { plan }); await page.evaluate(() => markLocks());
    same(await page.locator('#btn-present').evaluate(e => e.classList.contains('pro-lock')), false, `${plan} ${court}: a lock`); await page.click('#btn-present'); same([await full(page), await page.locator('.modal-backdrop.open').count()], [true, 0], `${plan} ${court}`); await ctx.close(); }
});
test('no text sells the full screen as a part of Club, only the name and the logo on it', async () => {
  const files = ['courtdraw-app.html', 'index.html', 'clubs/index.html', 'compare/index.html', 'pe-teachers/index.html', 'guides/one-tactics-board-multi-sport-club/index.html', 'scripts/pe-page.mjs', 'scripts/generate-guides.py'];
  const words = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/<!--[\s\S]*?-->|^\s*(\/\/|\/?\*).*$/gm, '');
  for (const f of files) { const old = words(f).match(/.{0,40}(presentation mode|full-screen presentation|projector-ready).{0,40}/i); assert(!old, `${f}: ${old?.[0]}`); }
  for (const [f, n] of [['courtdraw-app.html', 2], ['index.html', 2], ['clubs/index.html', 2], ['compare/index.html', 1], ['guides/one-tactics-board-multi-sport-club/index.html', 1]]) { const got = words(f).match(/name and logo on the full screen/gi)?.length || 0; assert(got >= n, `${f}: ${got} of ${n}`); }
  assert(!/tactic name, and phase controls/.test(words('guides/one-tactics-board-multi-sport-club/index.html')), 'the guide promises the name of the tactic');
});
// These browsers have no full screen of their own, as on an iPhone.
const forAll = page => page.evaluate(() => { for (const k of ['requestFullscreen', 'webkitRequestFullscreen']) document.documentElement[k] = undefined; });
const enter = async page => { await page.evaluate(() => enterPresentation()); await page.waitForTimeout(250); };
const FULL = ['smallest phone', '375', 'iPhone', '430', 'small phone on its side', 'phone on its side', 'Duo', 'Duo upright', 'iPad', 'iPad on its side', 'computer'];
for (const size of FULL) test(`${size}: without Club there is no name and no logo, and every court is larger than between the bars`, async () => {
  const { ctx, page } = await open(size, '/app?court=basketball_half'); await forAll(page); await bars(page);
  const sizes = () => page.evaluate(() => Object.fromEntries(COURTS.map(c => { state.courtId = c.id; state.objects = []; document.getElementById('court-svg').innerHTML = c.svg(); resetTokensToDefaults(); state.phases = state.phases.map(() => ({ objects: [], tokens: structuredClone(state.tokenPositions) })); syncCanvas(); return [c.id, _view.scale * 1000]; })));
  for (const n of [1, 3]) { await steps(page, n); const before = await sizes(); await enter(page); const after = await sizes(), ids = Object.keys(before), small = ids.filter(id => after[id] < before[id] - 1), more = ids.filter(id => after[id] > before[id] * 1.02).length; assert(!small.length, `${n} steps, smaller: ${small.map(id => `${id} ${before[id] | 0} > ${after[id] | 0}`)}`); assert(more >= ids.length * (size === 'Duo' || /iPad on|computer/.test(size) ? .6 : .9), `${n} steps: only ${more} of ${ids.length} are larger`);
    assert(!await page.locator('#pres-logo, #pres-club-name').evaluateAll(l => l.some(e => e.getClientRects().length)), 'a name or a logo'); await page.evaluate(() => exitPresentation()); await page.waitForTimeout(150); }
  assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
for (const size of FULL) test(`${size}: Exit is easy to reach, the steps only with steps, and nothing covers the court`, async () => {
  const { ctx, page } = await open(size, '/app?court=football_full', { storage: { courtdraw_free_court: 'football_full' } }); await forAll(page);
  for (const n of [1, 3]) { await steps(page, n); await enter(page);
    const got = await page.evaluate(() => { const at = s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom, free: e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) } : null; };
      const all = ['.pres-exit', '#pres-prev', '#pres-play-btn', '#pres-phase-label', '#pres-next'].map(at), tokens = [...document.querySelectorAll('.player-token')].map(t => t.getBoundingClientRect()), hit = (a, b) => a.l < b.right && a.r > b.left && a.t < b.bottom && a.b > b.top;
      return { all, covered: all.filter(Boolean).reduce((s, a) => s + tokens.filter(t => hit(a, t)).length, 0), over: all.filter(Boolean).some((a, i, l) => l.some((b, j) => i < j && a.l < b.r - .5 && a.r > b.l + .5 && a.t < b.b - .5 && a.b > b.t + .5)) }; });
    const [exit, ...rest] = got.all; for (const b of got.all.filter(Boolean)) assert(b.l >= 0 && b.t >= 0 && b.r <= SCREENS[size][0] && b.b <= SCREENS[size][1] && b.free, `${n}: ${JSON.stringify(b)}`); assert(exit && exit.r - exit.l >= 44 && exit.b - exit.t >= 44, 'Exit is small'); same(rest.map(Boolean), Array(4).fill(n > 1), `${n} steps: the controls`); same([got.covered, got.over], [0, false], `${n} steps: players under a button`);
    if (n > 1) { const strip = await page.evaluate(() => { const c = document.getElementById('board-area').getBoundingClientRect(), s = document.getElementById('presentation-overlay').getBoundingClientRect(); return Math.min(c.bottom - s.top, c.right - s.left); }); assert(strip <= .5, `the controls lie ${strip} px over the board`); await page.click('#pres-next'); same(await page.evaluate(() => state.currentPhase), 1, 'the next step'); }
    await page.click('.pres-exit'); await page.waitForTimeout(200); assert(!await full(page), 'it stays'); }
  await ctx.close();
});
test('Exit goes to a corner where no player stands', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await forAll(page); const corner = () => page.evaluate(() => { const r = document.querySelector('.pres-exit').getBoundingClientRect(); return (r.top < innerHeight / 2 ? 'top' : 'bottom') + (r.left < innerWidth / 2 ? ' left' : ' right'); });
  await enter(page); same(await corner(), 'top right', 'at first'); await page.evaluate(() => { const t = state.tokenPositions[0], e = document.querySelector('.pres-exit').getBoundingClientRect(), p = getPos({ clientX: e.left + 22, clientY: e.top + 22 }); t.pct = [p.nx / 1000, p.ny / 600]; renderTokensFromState(); syncCanvas(); }); assert(await corner() !== 'top right', 'over the player'); await ctx.close();
});
test('a window that opens there leaves the whole screen first, so that it is seen', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await forAll(page); await steps(page, 3); await enter(page); await page.click('#pres-play-btn'); await page.waitForTimeout(150); same([await full(page), await page.locator('#modal-paywall').isVisible()], [false, true], 'Play without Pro'); await ctx.close();
});
// A club: the same large court, its name and logo beside it.
const allCourts = page => page.evaluate(() => Object.fromEntries(COURTS.map(c => { state.courtId = c.id; state.objects = []; document.getElementById('court-svg').innerHTML = c.svg(); resetTokensToDefaults(); state.phases = state.phases.map(() => ({ objects: [], tokens: structuredClone(state.tokenPositions) })); syncCanvas();
  const box = e => { const r = e?.getBoundingClientRect(); return r?.width ? [r.left, r.top, r.right, r.bottom] : null; }, hit = (a, b) => a && b && a[0] < b[2] - .5 && a[2] > b[0] + .5 && a[1] < b[3] - .5 && a[3] > b[1] + .5, brand = box(document.getElementById('pres-club'));
  const lines = [...document.querySelectorAll('#court-svg :is(rect, line, circle, path, ellipse, polyline, polygon)')].filter(e => !e.closest('defs, clipPath') && !e.hasAttribute('clip-path') && e.getBBox().width < 1000).map(box).filter(Boolean), court = lines.length ? [0, 1, 2, 3].map(k => Math[k < 2 ? 'min' : 'max'](...lines.map(l => l[k]))) : null;
  return [c.id, { scale: Math.round(_view.scale * 1000), brand, inside: !brand || (brand[0] >= 0 && brand[1] >= 0 && brand[2] <= innerWidth && brand[3] <= innerHeight), players: [...document.querySelectorAll('.player-token')].filter(t => hit(brand, box(t))).length, exit: hit(brand, box(document.querySelector('.pres-exit'))), strip: document.body.classList.contains('full-steps') && hit(brand, box(document.getElementById('presentation-overlay'))), court: hit(brand, court) }]; })));
for (const size of FULL) test(`${size}: a club has the same large court, with its name and logo where no player stands`, async () => {
  const seen = {};
  for (const plan of ['', 'isClub']) { const { ctx, page } = await open(size, '/app?court=basketball_half', { plan }); await forAll(page); await page.evaluate(() => { state.clubName = 'Example Racquet Club'; state.clubLogoUrl = '/assets/can/link.webp'; });
    for (const n of [1, 3]) { await steps(page, n); await enter(page); seen[plan + n] = await allCourts(page); await page.evaluate(() => exitPresentation()); await page.waitForTimeout(150); }
    assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
  for (const n of [1, 3]) { const free = seen['' + n], club = seen['isClub' + n], ids = Object.keys(free);
    same(ids.filter(id => free[id].scale !== club[id].scale), [], `${n} steps: not the same court`); same(ids.filter(id => free[id].brand), [], 'a name without Club');
    for (const [what, bad] of Object.entries({ 'not there': c => !c.brand, 'outside': c => !c.inside, 'over a player': c => c.players, 'under Exit': c => c.exit, 'over the steps': c => c.strip })) same(ids.filter(id => bad(club[id])), [], `${n} steps, the name is ${what}`);
    const over = ids.filter(id => id !== 'whiteboard' && club[id].court); assert(over.length <= 4, `${n} steps: it lies on ${over.length} courts: ${over}`); }
});
test('the name of the club is whole or cut with dots, and a finger reaches the board through it', async () => {
  for (const size of ['smallest phone', 'phone on its side', 'computer']) for (const [name, logo] of [['TC Example', ''], ['The Very Long Name of a Sports Club With Many Teams and Words', '/assets/can/link.webp'], ['', '/assets/can/link.webp'], ['', '']]) { const { ctx, page } = await open(size, '/app?court=football_full', { plan: 'isClub', storage: { courtdraw_free_court: 'football_full' } }); await forAll(page); await page.evaluate(([n, l]) => { state.clubName = n; state.clubLogoUrl = l; }, [name, logo]); await enter(page); await page.waitForTimeout(150);
    const b = await page.locator('#pres-club').boundingBox(); same([!!b, await page.locator('#pres-logo').isVisible(), await page.locator('#pres-club-name').innerText().catch(() => '')], [!!(name || logo), !!logo, name], `${size}: ${name}`);
    if (b) { assert(b.x >= 0 && b.x + b.width <= SCREENS[size][0] - 50 && b.height <= 60, `${size}: ${JSON.stringify(b)}`); same(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('#board-area'), [b.x + b.width / 2, b.y + b.height / 2]), true, 'it takes the finger'); } await ctx.close(); }
});
test('a logo that does not load leaves the name alone', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { plan: 'isClub' }); await forAll(page); await page.evaluate(() => { state.clubName = 'TC Example'; state.clubLogoUrl = '/no-such-logo.png'; }); await enter(page); await page.waitForTimeout(300); same([await page.locator('#pres-logo').isVisible(), await page.locator('#pres-club-name').innerText()], [false, 'TC Example'], 'what is seen'); await ctx.close();
});

// The ground of the court goes on to every edge: no blue of the page around it.
Object.assign(SCREENS, { 'tall phone': [390, 844], 'tall phone on its side': [844, 390] });
for (const theme of ['dark', 'light']) test(`${theme}: the ground around every court is the ground of that court, and the page has its color back after it`, async () => {
  for (const size of ['iPhone', 'tall phone', 'tall phone on its side', 'Duo', 'iPad', 'computer']) { const { ctx, page } = await open(size, '/app?court=basketball_half', { theme }); await forAll(page);
    const look = () => page.evaluate(() => [document.body, document.getElementById('board-area')].map(e => getComputedStyle(e).backgroundColor).concat(document.querySelector('meta[name=theme-color]').content)), before = await look();
    for (const n of [1, 3]) { await steps(page, n); await enter(page);
      same(await page.evaluate(() => COURTS.filter(c => { state.courtId = c.id; document.getElementById('court-svg').innerHTML = c.svg(); syncCanvas(); const g = document.createElement('i'); g.style.color = document.querySelector('#court-svg rect').getAttribute('fill'); return !g.style.color || [document.body, document.getElementById('board-area')].some(e => getComputedStyle(e).backgroundColor !== g.style.color); }).map(c => c.id)), [], `${size}: another ground`);
      await page.evaluate(() => { const c = COURTS.find(c => c.id === 'basketball_half'); state.courtId = c.id; document.getElementById('court-svg').innerHTML = c.svg(); syncCanvas(); });
      const shot = (await page.screenshot()).toString('base64'), blue = await page.evaluate(async shot => { const i = new Image(); i.src = 'data:image/png;base64,' + shot; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const at = (a, b) => [...x.getImageData(a * (i.width - 1) | 0, b * (i.height - 1) | 0, 1, 1).data], out = []; for (let k = 0; k <= 1; k += .05) for (const p of [[k, 0], [k, 1], [0, k], [1, k]]) { const [r, , b] = at(...p); if (b > r + 60) out.push(p.map(v => v.toFixed(2)).join()); } return out; }, shot); same(blue, [], `${size}, ${n} steps: blue at the edge`);
      await page.evaluate(() => exitPresentation()); await page.waitForTimeout(150); }
    same(await look(), before, `${size}: after it`); await ctx.close(); }
});
test('the back gesture leaves the whole screen, not the board, and Exit leaves nothing behind', async () => {
  for (const plan of ['isClub', '']) { const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { plan }); await forAll(page); await page.evaluate(() => { window.sameBoard = true; }); const address = page.url();
    for (let i = 0; i < 2; i++) { await enter(page); await page.goBack(); await page.waitForTimeout(200); same([await full(page), page.url(), await page.evaluate(() => window.sameBoard)], [false, address, true], 'back'); }
    const at = () => page.evaluate(() => history.state?.fullScreen || false); await enter(page); same(await at(), true, 'its own place'); await page.click('.pres-exit'); await page.waitForTimeout(250); same([await full(page), await at(), page.url()], [false, false, address], 'Exit'); await enter(page); assert(await full(page), 'a second time'); await page.keyboard.press('Escape'); await page.waitForTimeout(200); same([await full(page), await at()], [false, false], 'Escape'); await ctx.close(); }
});
test('who leaves the full screen of the browser is back on the board', async () => {
  const { ctx, page } = await open('computer', '/app?court=basketball_half', { plan: 'isClub' }); await page.evaluate(() => { let on = null; Object.defineProperty(document, 'fullscreenElement', { get: () => on, configurable: true }); document.documentElement.requestFullscreen = async () => { on = document.documentElement; document.dispatchEvent(new Event('fullscreenchange')); }; window.leave = () => { on = null; document.dispatchEvent(new Event('fullscreenchange')); }; });
  await page.click('#btn-present'); await page.waitForTimeout(150); assert(await full(page), 'it does not open'); await page.evaluate(() => leave()); await page.waitForTimeout(250); same([await full(page), await page.locator('#toolbar').isVisible()], [false, true], 'after it'); await ctx.close();
});

// ── One line ──
test('all buttons stand on one line, with 0, 3 and 128 saved plays', async () => {
  for (const size of BARS) { const { ctx, page } = await open(size, '/app?court=basketball_half', { plan: 'isPro' }); await show(page, true);
    for (const n of [0, 3, 128]) { const got = await page.evaluate(n => { state.savedTactics = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'x' })); updateSaveCounter(); const rows = [...document.querySelectorAll('#toolbar .tb-btn')].filter(b => b.getClientRects().length).map(b => [b.id || b.dataset.tool, ...[0, 1].map(i => { const r = b.children[i].getBoundingClientRect(); return Math.round(r.top + r.height / 2); })]);
        const plays = document.getElementById('btn-my-plays'), b = document.getElementById('myplays-badge').getBoundingClientRect(), p = plays.getBoundingClientRect(), icon = plays.children[0].getBoundingClientRect(), next = plays.nextElementSibling; return { off: rows.filter(r => r[1] !== rows[0][1] || Math.abs(r[2] - rows[0][2]) > 1).map(String), seen: b.width > 0, text: document.getElementById('myplays-badge').textContent, corner: b.left >= icon.left + icon.width / 2 && b.top < icon.top + icon.height / 2, inside: b.top >= p.top && b.right <= p.right + 8 }; }, n);
      same(got.off, [], `${size}, ${n} plays: not on the line`); same([got.seen, got.text], [n > 0, n ? String(n) : ''], 'the number'); if (n) same([got.corner, got.inside], [true, true], `${size}: ${n} on the corner`); } await ctx.close(); }
});
test('Save, Share and More stay in reach on the Duo and on tablets on their side, also with the line about the free saves', async () => {
  Object.assign(SCREENS, { 'small iPad on its side': [1024, 768] });
  for (const size of ['Duo', 'small iPad on its side', 'iPad on its side']) { const { ctx, page } = await open(size, '/app?court=football_full');
    for (const all of [false, true]) { await show(page, all); await page.evaluate(() => { state.savedTactics = [1, 2, 3].map(id => ({ id, name: 'x' })); updateSaveCounter(); });
      for (const x of [0, 300, 5000]) same(await page.evaluate(x => { document.getElementById('toolbar').scrollLeft = x; return ['btn-save', 'btn-share', 'tb-more-toggle'].map(i => { const e = document.getElementById(i), r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && [r.left + 4, r.right - 4].every(x => e.contains(document.elementFromPoint(x, r.top + r.height / 2))); }); }, x), [true, true, true], `${size}, ${all ? 'open' : 'closed'}, at ${x}`); }
    await ctx.close(); }
});
test('on the Duo and a small iPad on its side nothing lies over My Plays, Sessions and the free saves before anybody scrolls', async () => {
  Object.assign(SCREENS, { 'small iPad on its side': [1024, 768] });
  for (const size of ['Duo', 'small iPad on its side', 'iPad on its side', 'computer']) for (const plan of ['', 'isPro']) { const { ctx, page } = await open(size, '/app?court=football_full', { plan }); await show(page, false);
    for (const n of [0, 3]) same(await page.evaluate(n => { state.savedTactics = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'x' })); updateSaveCounter(); return ['btn-my-plays', 'btn-sessions', ...(innerWidth > 1000 && !n ? ['save-counter'] : [])].filter(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return r.width && ![r.left + 2, (r.left + r.right) / 2, r.right - 2].every(x => e.contains(document.elementFromPoint(x, r.top + r.height / 2))); }); }, n), [], `${size} ${plan || 'free'}, ${n} plays: covered`); await ctx.close(); }
});
test('Sessions stands right after My Plays, also without More, and moves nothing in front of it', async () => {
  for (const size of ['smallest phone', 'iPhone', 'iPad', 'iPad on its side', 'Duo', 'computer']) for (const plan of ['', 'isPro']) for (const all of [false, true]) { const { ctx, page } = await open(size, '/app?court=football_full', { plan }); await show(page, all);
    const r = await page.evaluate(() => { const at = () => [...document.querySelectorAll('#toolbar .tb-btn')].slice(0, 6).map(b => [b.children[1].textContent, Math.round(b.offsetLeft)]), m = document.getElementById('btn-my-plays'), s = document.getElementById('btn-sessions'), a = m.getBoundingClientRect(), b = s.getBoundingClientRect(), before = at(); const next = b.left - a.right; s.style.display = 'none'; const without = at(); s.style.display = ''; return { next, w: b.width, h: b.height, before, without }; });
    assert(r.next >= 0 && r.next < 6 && r.w >= 44 && r.h >= 44, `${size} ${plan} ${all}: ${JSON.stringify(r)}`); same(r.before, r.without, size); same(r.before.map(x => x[0]), ['Select', 'Players', 'Arrow', 'Dash', 'Erase', 'Full screen'], size); await ctx.close(); }
});
test('the My Plays window has one quiet line to plan a training session, on every screen', async () => {
  for (const size of ['smallest phone', 'iPhone', 'iPad', 'Duo', 'phone on its side', 'computer']) for (const plan of ['', 'isPro', 'isClub']) { const { ctx, page } = await open(size, '/app?court=football_full', { plan }); await page.evaluate(() => { state.savedTactics = [{ id: 1, name: 'Corner', courtId: 'football_full', ts: 1, tokens: [], objects: [] }]; openLibrary(); }); await page.locator('#modal-library.open').waitFor(); await page.waitForTimeout(350);
    const line = page.locator('#library-to-session'); same((await line.innerText()).replace(/\s+/g, ' ').trim(), '📅 Plan a training session', `${size} ${plan}`); same(await page.locator('#btn-sessions .icon').textContent(), '📅', 'the same icon');
    const b = await line.boundingBox(), first = await page.locator('.tactic-row').first().boundingBox(), [w, h] = SCREENS[size]; assert(b.height >= 44 && b.height < 60 && b.x >= 0 && b.x + b.width <= w && b.y + b.height <= first.y + 1 && first.y < h - 44, `${size}: ${JSON.stringify([b, first])}`);
    await line.click(); await page.locator('#modal-session.open').waitFor(); assert(!await page.locator('#modal-library.open').count(), 'two windows'); same(page.wrong, [], 'errors'); await ctx.close(); }
});
let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  try { browser = await pw[engine].launch(); }
  catch (e) {
    // Never silent: a skipped engine must not look like a passing one. In CI
    // it is a failure, because the workflow installs both.
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${wanted.length} tests did NOT run`);
    continue;
  }
  const queue = [...wanted];
  await Promise.all([1, 2, 3].map(async () => {
    for (let t; (t = queue.shift());) {
      try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
