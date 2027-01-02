// The best features stand where coaches see them: the plays beside the name of the
// court, the tools and the list in the paywall in the order in which they are used.
//
// Chromium and WebKit, the pages from this folder, Firebase replaced by a stub.
//
// Run: node tests/plays-button.mjs [part of a test name]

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
const { pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const NUMBER = require(path.join(ROOT, 'tactics-library.js')).length, read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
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
const PLAYS = '#btn-pro-library';

for (const theme of ['dark', 'light']) test(`"Plays" stands beside the court on every screen, ${theme}`, async () => {
  for (const size of Object.keys(SCREENS)) for (const seen of [false, true]) {
    const { ctx, page } = await open(size, '/app?court=basketball_half', { theme, storage: seen ? { cd_community_opened: '1' } : {} }); await bars(page);
    const r = await page.evaluate(q => {
      const box = e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; }, chip = document.getElementById('court-name-chip'), b = document.querySelector(q), head = document.getElementById('app-header'), out = [], P = box(b), C = box(chip), H = box(head);
      if (b.closest('#toolbar')) out.push('still in the toolbar');
      if (P.l < C.r + 4 || P.l > C.r + 14 || Math.abs((P.t + P.b) - (C.t + C.b)) > 3) out.push('not beside the court');
      if (P.h < 36 || P.r > innerWidth || P.t < 0 || P.b > H.b + .5) out.push(`no room: ${JSON.stringify(P)}`);
      const hit = [[P.l + 6, P.t + 6], [P.r - 6, P.b - 6]].every(([x, y]) => b.contains(document.elementFromPoint(x, y))); if (!hit) out.push('something lies on it');
      for (const e of head.querySelectorAll('button')) { const x = box(e); if (e !== b && x.w && x.l < P.r && x.r > P.l && x.t < P.b && x.b > P.t) out.push(`${e.id} lies on it`); }
      if (!/^Plays/.test(b.innerText.trim()) || !b.querySelector('svg')) out.push('its words'); if (b.scrollWidth > b.clientWidth + 1) out.push('its words are cut');
      if (head.scrollWidth > head.clientWidth + 1) out.push('the bar is too wide'); if (getComputedStyle(b).backgroundColor !== 'rgb(255, 255, 255)') out.push('not white');
      const names = COURTS.filter(c => { setCourtChip(c); return chip.scrollWidth > chip.clientWidth + 1 && box(chip).w < 90 || box(b).r > innerWidth; }).map(c => c.id); if (names.length) out.push(`names: ${names}`);
      if (getComputedStyle(chip).textOverflow !== 'ellipsis') out.push('no dots');
      return out;
    }, PLAYS); assert(!r.length, `${size}${seen ? '' : ', new'}: ${r.join(' | ')}`); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
test('the bars are as high as before, so the court keeps every pixel', async () => {
  const want = { 'smallest phone': 94, iPhone: 94, 'large phone': 94, iPad: 56, computer: 56, 'iPad on its side': 56, 'phone on its side': 40, 'small phone on its side': 40 };
  for (const [size, high] of Object.entries(want)) { const { ctx, page } = await open(size, '/app?court=basketball_half'); same(await page.evaluate(() => document.getElementById('app-header').offsetHeight), high, size); await ctx.close(); }
});
test('it opens the plays of the sport of the court, ours before those of the coaches', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await bars(page);
  await page.evaluate(() => { window.__communityPlays = [{ id: 'x1', name: 'A Coach Play', sport: 'Basketball', courtId: 'basketball_half', authorName: 'A coach', objects: [], tokenPositions: [] }]; }); await page.locator(PLAYS).tap();
  same(await page.locator('#community-lib-header h2').innerText(), 'Plays', 'the title'); same(await page.getAttribute('#community-library-modal', 'aria-label'), 'Plays', 'its name');
  same(await page.evaluate(() => { const b = document.querySelector('#community-lib-sport-tabs .active').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; }), true, 'the chosen sport is in view');
  const cards = []; // page by page, as many as there are
  for (let k = 0, before = ''; k < 20; k++) { await page.evaluate(n => { commLibState.page = n; renderCommunityGrid(); }, k); const now = await page.locator('.comm-card .comm-card-name').allTextContents(); if (now.join() === before) break; cards.push(...now); before = now.join(); }
  same(new Set(cards).size, cards.length, 'a play twice'); assert(cards.length > 3 && cards.at(-1).trim() === 'A Coach Play', cards.join());
  for (const [court, sport] of [['padel', 'Padel'], ['football_full', 'Football'], ['rugby_union', 'Rugby'], ['ice_hockey', 'Ice Hockey'], ['futsal', 'Futsal'], ['squash', 'Squash'], ['whiteboard', 'All']]) for (const plan of [false, true]) same(await page.evaluate(([c, p]) => { closeCommunityLibrary(); state.isPro = p; state.courtId = c; openCommunityLibrary(); return commLibState.sport; }, [court, plan]), sport, court);
  assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('"New" stands on it until it has been opened once', async () => {
  for (const size of ['smallest phone', 'computer']) { const { ctx, page } = await open(size, '/app?court=basketball_half'); await bars(page); const b = page.locator(PLAYS), mark = () => b.evaluate(e => { const s = getComputedStyle(e, '::after').content; return s === 'none' ? '' : s.replace(/"/g, ''); });
    same([await mark(), await b.getAttribute('aria-label')], [size === 'smallest phone' ? '' : 'New', 'Plays, new'], 'before'); if (size === 'smallest phone') same(await b.evaluate(e => getComputedStyle(e, '::after').width), '8px', 'a dot, where the word has no room'); assert(!await page.evaluate(() => document.querySelector('.modal-backdrop.open, #community-library-modal.open')), 'something opened by itself'); await b.click(); await page.click('.comm-close-btn'); same([await mark(), await b.getAttribute('aria-label')], ['', 'Plays'], 'after'); same(await b.evaluate(e => getComputedStyle(e, '::after').content), 'none', 'after: no mark'); await ctx.close(); }
  const { ctx, page } = await open('iPhone', '/app'); same(await page.evaluate(() => { document.body.classList.add('share-view'); markPlays(); return document.getElementById('btn-pro-library').classList.contains('is-new'); }), false, 'who opens a shared play'); await ctx.close();
});
test('nothing in the app speaks of a Community button or library any more', () => {
  const app = read('courtdraw-app.html').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''); same(app.match(/[^\n]{0,40}(Community (button|Library|Tactic)|Publish(ed)? to Community|🌐 Community)[^\n]{0,40}/g) || [], [], 'found');
});

const ORDER = ['Select', 'Players', 'Formations', '|', 'Arrow', 'Dash', 'Erase', 'Full screen', 'Line', 'Curve L', 'Curve R', 'Circle', 'Zone', 'Text', '|', 'colours', '|', 'My Plays', '|', 'Reset', 'Clear', '|', 'Media', 'Print', 'PNG', '|', 'Free tools', 'Follow us', 'Cookies'];
const order = page => page.evaluate(() => { const at = [...document.querySelectorAll('#toolbar > *')].filter(e => e.getClientRects().length && e.offsetWidth).sort((a, b) => a.offsetLeft - b.offsetLeft || 0).map(e => e.matches('.tool-sep') ? '|' : e.querySelector('input[type=color], .color-dot') ? 'colours' : e.id === 'save-counter' ? '' : e.children[1]?.textContent).filter(Boolean); return at.filter((x, i) => x !== at[i - 1]); });
const plain = all => { const out = []; for (const x of all.filter(x => !['Save', 'Share', 'More', 'Less'].includes(x))) if (out.at(-1) !== x && !(x === 'colours' && out.includes('colours'))) out.push(x); return out.filter((x, i) => !(x === '|' && (out[i + 1] === '|' || i === out.length - 1))); };
for (const size of ['iPhone', 'iPad', 'computer']) test(`${size}: the tools stand in the new order, and none is gone`, async () => {
  const { ctx, page } = await open(size, '/app?court=football_full', { storage: { courtdraw_free_court: 'football_full' } }); await bars(page); await page.evaluate(() => { const t = document.getElementById('toolbar'); if (!t.classList.contains('tb-expanded')) toggleToolbarExpanded(); t.scrollLeft = 0; });
  // A narrow phone has no room for the first line, and there Erase comes before Dash.
  const here = all => size === 'iPhone' ? all.filter((x, i) => !(x === '|' && all[i - 1] === 'Formations')).map(x => ({ Dash: 'Erase', Erase: 'Dash' })[x] || x) : all;
  same(plain(await order(page)), here(ORDER), 'open'); await page.evaluate(() => toggleToolbarExpanded()); const short = plain(await order(page)); same(short, here(['Select', 'Players', 'Formations', '|', 'Arrow', 'Dash', 'Erase', 'Full screen', '|', 'colours', '|', 'My Plays']), 'closed'); await ctx.close();
});
test('Save and Share stay at the right edge while the tools scroll', async () => {
  for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer']) { const { ctx, page } = await open(size, '/app?court=basketball_half'); await bars(page); await page.evaluate(() => { const t = document.getElementById('toolbar'); if (!t.classList.contains('tb-expanded')) toggleToolbarExpanded(); });
    for (const x of [0, 300, 5000]) { const r = await page.evaluate(x => { document.getElementById('toolbar').scrollLeft = x; return ['btn-save', 'btn-share'].map(i => { const b = document.getElementById(i).getBoundingClientRect(); return b.right <= innerWidth + 1 && (innerWidth > 900 || b.left >= innerWidth - 130) && document.getElementById(i).contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }); }, x); same(r, [true, true], `${size} at ${x}`); } await ctx.close(); }
});
test('the use of a button is counted with its name, after consent only', async () => {
  const { ctx, page } = await open('computer', '/app?court=basketball_half', { choice: 'yes' }), names = async () => (await events(page, 'button_use')).map(e => e.button);
  await page.click('[data-tool="dashed-arrow"]'); await page.click('#btn-formations'); await page.click('#court-name-chip'); await page.evaluate(() => closeModal('modal-court-picker')); await page.click(PLAYS); await page.click('.comm-close-btn'); same(await names(), ['dashed-arrow', 'formations', 'court', 'plays'], 'the names');
  const unnamed = await page.evaluate(() => { if (!document.getElementById('toolbar').classList.contains('tb-expanded')) toggleToolbarExpanded(); return [...document.querySelectorAll('#app-header button, #phase-bar button, #toolbar button')].filter(b => !/^[a-z][a-z-]+$/.test(buttonName(b))).map(b => b.outerHTML.slice(0, 90)); }); same(unnamed, [], 'without a name');
  const all = await page.evaluate(() => [...document.querySelectorAll('#app-header button, #phase-bar button:not(.phase-dot), #toolbar button')].map(buttonName)); same(all.filter((x, i) => all.indexOf(x) !== i), [], 'the same name twice'); await ctx.close();
});

// ── The paywall ──
const COURTS_TILE = 'WIDE 🏟 All 38 courts', WATCH = `WIDE 👀 Watch all ${NUMBER} plays move`, ANIMATE = 'WIDE ▶️ Animate your own plays', SMALL = [`Change all ${NUMBER} ready-made plays`, 'Save a play as a video clip', 'Draw on match video and photos', 'Unlimited training sessions', 'All 20 ready-made PE lessons', 'Unlimited saves', 'Clean pictures and PDF'], PUBLISH = 'Publish to the library';
const wall = page => page.evaluate(() => { const cells = [...document.querySelectorAll('#modal-paywall .pw-cell')].filter(c => c.getClientRects().length).map(c => { const b = c.getBoundingClientRect(); return { name: c.querySelector('.pw-feat').innerText.trim(), wide: b.width > c.parentNode.clientWidth * .8, t: b.top, l: b.left }; }), small = cells.filter(c => !c.wide).length;
  return { title: document.getElementById('paywall-hero-title').textContent, why: document.getElementById('paywall-reason').textContent, list: [...cells].sort((a, b) => a.t - b.t || a.l - b.l).map(c => (c.wide ? 'WIDE ' : '') + c.name), read: cells.map(c => (c.wide ? 'WIDE ' : '') + c.name), even: small % 2 === 0, also: !!document.getElementById('pw-also').getClientRects().length }; });
const WALLS = {
  'the Upgrade button': [() => openPaywall(null, 'upgrade_badge'), 'Every Court, and Plays That Move', []],
  'a locked court': [() => openCourtPaywall('Basketball', 'ice_hockey'), 'Unlock Ice Hockey', []],
  'the play button': [() => { showFeaturePreview('animation'); skipFeaturePreview(); }, 'Animate Your Own Plays', 'animation'],
  'the play window': [() => { showFeaturePreview('animation', '', 'play_window'); skipFeaturePreview(); }, 'Animate Your Own Plays', 'animation'],
  'a play in steps to share': [() => openPaywall('Sharing a play with more than one phase is a Pro feature.', 'share_phases'), 'Animate Your Own Plays', 'animation'],
  'the saves': [() => openPaywall('You have used all 3 free saves.', 'save_cap'), 'Save as Many Plays as You Like', 'Unlimited saves'],
  'a video': [() => { showFeaturePreview('video', 'This is a Pro feature, with a sentence of its own.'); skipFeaturePreview(); }, 'Draw on Match Video and Photos', 'Draw on match video and photos'],
  'a session': [() => { showFeaturePreview('session', 'This is a Pro feature, with a sentence of its own.'); skipFeaturePreview(); }, 'Plan the Whole Season', 'Unlimited training sessions'],
  'a clip': [() => { exportClip(); skipFeaturePreview(); }, 'Save Your Play as a Video', 'Save a play as a video clip'],
  'a print': [() => { exportPDF(); skipFeaturePreview(); }, 'Clean Pictures and PDF', 'Clean pictures and PDF'],
  'the notes': [() => { showFeaturePreview('tags', 'This is a Pro feature, with a sentence of its own.'); skipFeaturePreview(); }, 'Notes, Tags and Ratings', 'Notes, tags and ratings'],
};
for (const [from, [act, title, first]] of Object.entries(WALLS)) test(`the paywall from ${from}: its headline, its feature first, an even list`, async () => {
  for (const size of ['iPhone', 'smallest phone', 'computer']) { const { ctx, page } = await open(size, '/app?court=basketball_half'); await page.evaluate(act); await page.waitForTimeout(200); const w = await wall(page); same(w.title, title, 'the headline');
    const want = first === 'animation' ? [ANIMATE, COURTS_TILE, WATCH, ...SMALL, PUBLISH] : first.length ? around(first) : [COURTS_TILE, WATCH, ANIMATE, ...SMALL, PUBLISH];
    same(w.list, want, 'the list'); same(w.read, want, 'the order for a screen reader'); assert(w.even, 'an empty place'); same(w.also, !w.list.includes(PUBLISH), 'the library is named once'); assert(!/undefined|null/.test(w.why) && w.why.length > 20, w.why);
    const wide = await page.evaluate(() => [...document.querySelectorAll('#modal-paywall .modal-sheet, #modal-paywall .pw-cell, #paywall-hero-title')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + .5).map(e => e.className || e.id)); assert(!wide.length, `${size}: too wide: ${wide}`); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
function around(first) { const icon = { 'Unlimited saves': '💾', 'Draw on match video and photos': '📹', 'Unlimited training sessions': '📅', 'Save a play as a video clip': '🎬', 'Clean pictures and PDF': '🖨', 'Notes, tags and ratings': '📝' }[first], rest = SMALL.filter(x => x !== first); return [`WIDE ${icon} ${first}`, COURTS_TILE, WATCH, ANIMATE, ...rest, ...(rest.length % 2 ? [PUBLISH] : [])]; }
test('a locked court is named, tapped in the list or drawn on', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await page.evaluate(() => { openCourtPicker(); }); await page.locator('.court-card', { hasText: 'Padel' }).first().tap(); let w = await wall(page); same(w.title, 'Unlock Padel', 'from the list'); assert(/Basketball/.test(w.why) && /Cancel before the trial ends and you pay nothing\./.test(w.why), w.why); same((await events(page, 'paywall_shown')).at(-1).attempted_court, 'padel', 'the event');
  await page.evaluate(() => { closeModal('modal-paywall'); closeModal('modal-court-picker'); switchCourt('tennis_singles', false); }); await page.evaluate(() => { state.courtId = 'tennis_singles'; openCourtPaywall('Basketball'); }); same((await wall(page)).title, 'Unlock Tennis (Singles)', 'from the board'); await ctx.close();
});
test('the large tile shows a small play that moves, a press stops it, and it ends with the window', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await page.evaluate(() => openPaywall(null, 'upgrade_badge')); const box = page.locator('#modal-paywall .pw-play'), at = () => box.evaluate(e => [...e.querySelectorAll('[data-t]')].map(x => x.getAttribute('transform')).join()); await page.waitForFunction(() => document.querySelector('.pw-play svg')); const a = await at(); for (let k = 0; k < 80 && await at() === a; k++) await page.waitForTimeout(100); assert(await at() !== a, 'it does not move'); // up to 8 s: WebKit without a screen draws slowly now and then
  await box.scrollIntoViewIfNeeded(); await box.tap(); const b = await at(); await page.waitForTimeout(400); same(await at(), b, 'it goes on'); same(await box.getAttribute('aria-label'), 'Play', 'its name'); await page.evaluate(() => closeModal('modal-paywall')); same(await box.evaluate(e => e.children.length), 0, 'after closing'); await ctx.close();
  const o = await open('iPhone', '/app?court=basketball_half', { before: c => c.route(/\/plays\//, r => r.abort()) }); await o.page.evaluate(() => openPaywall(null, 'upgrade_badge')); await o.page.waitForTimeout(500); assert(!await o.page.locator('.pw-play').isVisible(), 'an empty box without a connection'); assert(!o.page.wrong.length, o.page.wrong.join()); await o.ctx.close();
});
test('Clip has a preview of its own, about the video', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await page.evaluate(() => exportClip()); same(await page.textContent('#fp-title'), 'Save Your Play as a Video', 'the title'); assert(!/watermark|PNG/i.test(await page.textContent('#fp-desc')), 'the text'); await page.waitForFunction(() => document.querySelector('.fp-play svg')); await page.evaluate(() => skipFeaturePreview()); same((await events(page, 'paywall_shown')).at(-1).source, 'feature:clip', 'the source'); await ctx.close();
});
test('a click on a plan says which window it came from', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await page.evaluate(() => { showFeaturePreview('animation', '', 'play_window'); skipFeaturePreview(); }); await page.locator('#modal-paywall .pw-cta-primary').first().tap(); same((await events(page, 'upgrade_cta_click')).map(e => [e.plan, e.source]), [['proMonthly', 'play_window']], 'the event'); await ctx.close();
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
