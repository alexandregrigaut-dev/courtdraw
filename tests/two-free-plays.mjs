// Every ready-made play can be opened by everybody. Two in every sport move for
// everybody, the others with Pro, Club or a trial. Plays of coaches: play-shared.mjs.
//
// Chromium and WebKit, the pages from this folder, Firebase replaced by a stub.
//
// Run: node tests/two-free-plays.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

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
Object.assign(SCREENS, { '375': [375, 667], '430': [430, 740], 'small Android': [360, 640], Duo: [951, 586], 'Duo upright': [586, 951] });
const BARS = ['smallest phone', '375', 'iPhone', '430', 'phone on its side', 'Duo', 'iPad', 'iPad on its side', 'computer'];
const show = (page, all) => bars(page).then(() => page.evaluate(all => { const t = document.getElementById('toolbar'); if (t.classList.contains('tb-expanded') !== all) toggleToolbarExpanded(); t.scrollLeft = 0; }, all));
const steps = (page, n) => page.evaluate(n => { state.phases = Array.from({ length: n }, () => ({ objects: [], tokens: structuredClone(state.tokenPositions) })); state.currentPhase = 0; updatePhaseUI(); syncCanvas(); }, n);
const isOpen = (page, id) => page.evaluate(id => document.getElementById(id)?.classList.contains('open') || false, id);
const full = page => page.evaluate(() => document.body.classList.contains('presentation-mode'));



const runs = page => page.evaluate(() => !!animInterval);
const LIBRARY = require(path.join(ROOT, 'tactics-library.js')), { FREE_MOVES, PLAY_PAGES, pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js')), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const byId = id => LIBRARY.find(p => p.id === id), isFree = p => FREE_MOVES.includes(p.id), SPORTS_OF = [...new Set(LIBRARY.map(p => p.sport))], ROTATION = 'volleyball_51_rotation';
const paid = LIBRARY.filter(p => !isFree(p)), PRO_PLAY = 'basketball_horns', FREE_PLAY = 'basketball_pick_and_roll';
const files = (dir = '.') => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(f => (/^(node_modules|tests|netlify|match-day|\.)/.test(f.name) ? [] : f.isDirectory() ? files(path.join(dir, f.name)) : /\.(html|txt)$/.test(f.name) ? [path.join(dir, f.name)] : []));
const words = html => html.replace(/<\/(li|p|h\d|a|div)>/g, '. ').replace(/<(script|style)\b(?![^>]*ld\+json)[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// ── The list ──
test('two plays in every sport are free, they are in the library, and they come first', () => {
  same(FREE_MOVES.length, new Set(FREE_MOVES).size, 'twice'); same(FREE_MOVES.filter(id => !byId(id)), [], 'not in the library');
  for (const s of SPORTS_OF) { const own = LIBRARY.filter(p => p.sport === s); same([own.filter(isFree).length, own.slice(0, 2).every(isFree)], [2, true], s); }
  same(files().concat(['courtdraw-app.html']).filter(f => FREE_MOVES.slice(0, 6).every(id => read(f).includes(`'${id}'`))), [], 'the list stands a second time');
});
test('every free play really moves: beats on its page, with a script; the rotations have their buttons', () => {
  for (const id of FREE_MOVES) { const h = read(`.${pageOf(id)}index.html`); if (id === ROTATION) { assert(/src\/rotation\.js/.test(h) && /id="rot-next"/.test(h), id); continue; }
    const m = JSON.parse(h.match(/id="pl-moves">([^<]*)/)[1]); assert(m.beats.length > 1 && m.beats.some(b => b.run.length || b.ball) && /src\/play-motion\.js/.test(h) && /id="pl-play"/.test(h), id); }
});

// ── The pages ──
test('no page of a Pro play promises a drawing that moves, in Google or on the page', () => {
  for (const p of paid) { const h = read(`.${pageOf(p.id)}index.html`), all = `${(h.match(/content="[^"]*"/g) || []).join(' ')} ${words(h)} ${(h.match(/ld\+json">[\s\S]*?<\/script>/g) || []).join()}`.replace(/Watch it move in CourtDraw/g, ''); const m = all.match(/.{0,40}(moving (diagram|picture)|diagram that moves|see it move|watch it move|animat).{0,40}/i); assert(!m, `${p.id}: ${m?.[0]}`); }
});
test('the page of a Pro play keeps its drawing, all steps and the data for the app, and does not move', () => {
  for (const p of paid) { const h = read(`.${pageOf(p.id)}index.html`), page = PLAY_PAGES.find(x => x.id === p.id);
    assert(!/play-motion\.js|id="pl-play"|id="pl-step"/.test(h), `${p.id}: it moves`); same([(h.match(/<svg class="(lying|upright)"/g) || []).length, (h.match(/<li data-b=/g) || []).length], [2, page.beats.flatMap(b => b.steps).length], p.id); assert(JSON.parse(h.match(/id="pl-moves">([^<]*)/)[1]).beats.length, `${p.id}: no data`);
    assert(h.includes(`href="/app?play=${p.id}&watch=1"`) && />Watch it move in CourtDraw</.test(h) && h.includes(`href="/app?play=${p.id}"`), `${p.id}: the ways to the app`);
    for (const f of LIBRARY.filter(x => isFree(x) && x.sport === p.sport)) assert(h.match(/<p class="pl-free">[\s\S]*?<\/p>/)[0].includes(`href="${pageOf(f.id)}"`), `${p.id}: no way to ${f.id}`); }
});
for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer']) test(`${size}: a Pro page shows the play with its ball, still, and its button on the first screen`, async () => {
  for (const id of [PRO_PLAY, 'football_corner_near_post']) { const { ctx, page } = await open(size, pageOf(id)); const pic = page.locator('.pl-board > svg:visible'); same(await pic.count(), 1, 'the drawing'); same(await pic.locator('[data-ball]').evaluate(e => getComputedStyle(e).visibility), 'visible', 'the ball');
    const at = await pic.innerHTML(); await page.waitForTimeout(1200); same(await pic.innerHTML() === at, true, 'it stays'); const b = await page.locator('#pl-watch').boundingBox(); assert(b.height >= 44 && b.x >= 0 && b.x + b.width <= SCREENS[size][0], JSON.stringify(b)); if (size !== 'smallest phone') assert(b.y + b.height <= SCREENS[size][1], `${id}: the button is at ${b.y}`);
    same(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'too wide'); for (const a of await page.locator('.pl-free a').all()) assert((await a.boundingBox()).height >= 44, 'a small link'); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
test('its button opens the play in the app: the play window with Pro, the paywall and the drawing without', async () => {
  for (const plan of ['', 'isPro', 'isClub']) { const { ctx, page } = await open('iPhone', pageOf(PRO_PLAY)); await ctx.addInitScript(p => { if (p) addEventListener('DOMContentLoaded', () => Object.defineProperty(state, p, { get: () => true, set() {} })); }, plan);
    await page.click('#pl-watch'); await page.waitForFunction(() => document.querySelector('#watch-window.open, #modal-paywall.open')); same([await isOpen(page, 'watch-window'), await isOpen(page, 'modal-paywall')], [!!plan, !plan], plan || 'free'); same(await page.evaluate(() => state.readyPlay?.name), 'Horns Set', 'the play on the board'); same(new URL(page.url()).search, '', 'the address'); await ctx.close(); }
});
test('who pays and is still being recognised sees no paywall', async () => {
  for (const [name, plan, wall] of [['Pro', { isPro: true }, false], ['free', {}, true], ['a plan that cannot be read', null, false]]) { const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await page.evaluate(() => { window.__currentUser = { uid: 'u1' }; window.__planState = null; });
    await page.evaluate(id => { watchPlay(id, 'board'); }, PRO_PLAY); await page.waitForTimeout(600); same([await isOpen(page, 'watch-window'), await isOpen(page, 'modal-paywall')], [false, false], `${name}: while it waits`);
    await page.evaluate(p => { window.__planState = p ? { uid: 'u1' } : { uid: 'u1', error: true }; Object.assign(state, p); }, plan); await page.waitForTimeout(500); if (!plan) await page.waitForTimeout(4500); same([await isOpen(page, 'watch-window'), await isOpen(page, 'modal-paywall')], [!wall, wall], name); await ctx.close(); }
});

// ── The app ──
// The plays of the coaches come a moment after the first look, and the list is drawn again.
const list = async (page, sport) => { await page.evaluate(() => openCommunityLibrary()); await page.waitForFunction(() => window.__communityPlays !== null); if (sport) await page.evaluate(s => { commLibState.sport = s; commLibState.page = 0; renderCommunityGrid(); }, sport); await page.waitForTimeout(150); };
test('the list: the two free plays first in every sport, and a mark on every Watch button', async () => {
  for (const [plan, marks] of [['', true], ['isPro', false]]) { const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { plan }); await page.evaluate(() => markLocks());
    for (const s of SPORTS_OF) { await list(page, s); const got = await page.locator('.comm-card').evaluateAll(l => l.map(c => ({ name: c.querySelector('.comm-card-name').textContent, mark: [...c.querySelectorAll('.comm-steps b')].filter(b => b.getClientRects().length).map(b => b.textContent).join() , says: c.querySelector('.comm-steps').getAttribute('aria-label') })));
      const own = LIBRARY.filter(p => p.sport === s); same(got.map(g => g.name), own.slice(0, got.length).map(p => p.name), s); same(got.map(g => g.mark), own.slice(0, got.length).map(p => (marks ? (isFree(p) ? 'Free' : 'Pro') : '')), `${s}: marks`); if (marks) assert(got.every((g, i) => g.says.includes(isFree(own[i]) ? ', free' : ', part of Pro')), `${s}: ${got[0].says}`); }
    await ctx.close(); }
});
for (const size of ['smallest phone', 'iPhone', 'phone on its side', 'iPad', 'computer']) test(`${size}: a Pro play asks by its name, under its own drawing where the first step moves, with the way to the two free ones`, async () => {
  const { ctx, page } = await open(size, '/app?court=basketball_half', { choice: 'yes' }); await list(page, 'Basketball'); await page.locator('.comm-card', { hasText: 'Horns Set' }).locator('.comm-steps').click(); await page.waitForTimeout(300);
  same([await isOpen(page, 'modal-paywall'), await isOpen(page, 'watch-window'), await page.textContent('#paywall-hero-title')], [true, false, 'Watch “Horns Set” Move'], 'the paywall'); await page.waitForFunction(() => document.querySelector('.pw-back [data-ball]'));
  assert(await page.evaluate(async id => { const p = new DOMParser().parseFromString(await (await fetch(stepsOf(id).href)).text(), 'text/html'), all = [...p.querySelectorAll('.pl-board .lying [data-t] text')].map(t => t.textContent); return JSON.stringify(all) === JSON.stringify([...document.querySelectorAll('.pw-back [data-t] text')].map(t => t.textContent)); }, PRO_PLAY), 'not the play they asked for');
  // Its places are written down in the page, picture by picture: it comes to a rest after the step, runs again and rests at the same place. The recording may begin anywhere in this.
  await page.evaluate(() => { window.walk = []; const look = () => { const k = [...document.querySelectorAll('.pw-back [data-t], .pw-back [data-ball]')].map(g => g.getAttribute('transform')).join(); if (walk.at(-1)?.k !== k) walk.push({ t: performance.now(), k }); requestAnimationFrame(look); }; look(); });
  await page.waitForFunction(() => { const rests = walk.map((w, i) => ({ i, k: w.k })).filter(({ i }) => walk[i + 1]?.t - walk[i].t >= 1000); return rests.some(a => rests.some(b => b.k === a.k && b.i - a.i > 3)); }, null, { timeout: 30000 }).catch(async () => { throw new Error(`no rest after the first step, or no second run: ${await page.evaluate(() => `${walk.length} pictures, rests ${walk.map((w, i) => Math.round(walk[i + 1]?.t - w.t)).filter(ms => ms >= 500)}`)}`); });
  const pic = await page.locator('.pw-back > svg').boundingBox(), said = await page.locator('.pw-step').boundingBox(), title = await page.locator('#paywall-hero-title').boundingBox(); assert(pic.height >= 90 && pic.x >= 0 && pic.y + pic.height <= said.y + 1 && said.y + said.height <= title.y + 1, `something lies over the drawing: ${JSON.stringify([pic, said, title])}`);
  const cta = await page.locator('#modal-paywall .modal-body > .pw-cta-primary').boundingBox(); if (size !== 'phone on its side') assert(cta.y + cta.height <= SCREENS[size][1], `the trial button is at ${cta.y}`);
  same(await page.locator('#pw-free > *').allTextContents(), ['Pick and Roll', 'Give and Go'], 'the free ones'); for (const b of await page.locator('#pw-free > *').all()) { const r = await b.boundingBox(); assert(r.height >= 44 && r.x >= 0 && r.x + r.width <= SCREENS[size][0], JSON.stringify(r)); }
  same([(await events(page, 'paywall_shown')).map(e => e.source), await events(page, 'play_locked')], [['library_play'], [{ play_id: PRO_PLAY, place: 'community' }]], 'what is counted');
  await page.click('#pw-free > :first-child'); await page.waitForFunction(() => document.querySelector('#watch-window.open:not(.loading)')); same([await isOpen(page, 'modal-paywall'), await page.textContent('.ww-name'), await isOpen(page, 'community-library-modal')], [false, 'Pick and Roll', true], 'the free play'); await page.waitForTimeout(900);
  same(await events(page, 'play_watched'), [{ play_id: FREE_PLAY, access: 'free', place: 'community' }], 'watched'); await page.click('.ww-close'); assert(await isOpen(page, 'community-library-modal'), 'the list is gone'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('on a slow device too the first step reaches its end before it begins again', async () => {
  const { ctx, page } = await open('computer', '/app?court=basketball_half'); await page.evaluate(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 200); window.cancelAnimationFrame = clearTimeout; });
  await page.evaluate(id => askToWatch(id, 'board'), PRO_PLAY); await page.waitForFunction(() => document.querySelector('.pw-back [data-ball]') && document.querySelector('.pw-step').textContent);
  const rests = await page.evaluate(async () => { const at = () => [...document.querySelectorAll('.pw-back [data-t], .pw-back [data-ball]')].map(g => g.getAttribute('transform')).join(), start = at(), rests = [], until = performance.now() + 22000; let k = start, t = performance.now(); while (performance.now() < until && rests.length < 2) { await new Promise(r => setTimeout(r, 40)); const now = at(); if (now === k) continue; if (k !== start && performance.now() - t >= 1500) rests.push(k); k = now; t = performance.now(); } return rests; });
  assert(rests.length === 2 && rests[0] === rests[1], `it came to rest ${rests.length} times`); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('the Pro window names the step that moved as the page of the play counts it, for every play of Pro', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half');
  const wrong = await page.evaluate(async ids => { const bad = []; for (const id of ids) { askToWatch(id, 'board'); for (let i = 0; i < 100 && !document.querySelector('.pw-step').textContent; i++) await new Promise(r => setTimeout(r, 20));
    const p = new DOMParser().parseFromString(await (await fetch(stepsOf(id).href)).text(), 'text/html'), all = [...p.querySelectorAll('.pl-steps li')].map(li => li.dataset.b), first = [...p.querySelectorAll('.pl-steps li')].slice(0, all.filter(b => b === '0').length).map(li => li.textContent.trim()); while (first.length > 1 && first.join(' ').length > 165) first.pop(); const n = first.length, said = first.join(' '), want = `Step${n === 1 ? ' 1' : `s 1 ${n === 2 ? 'and' : 'to'} ${n}`} of ${all.length}: ${said}`, got = document.querySelector('.pw-step').textContent, title = document.getElementById('paywall-hero-title').textContent, play = _libraryPlays().find(t => t.id === id);
    if (got !== want || !title.includes(play.name) || !document.querySelector('.pw-back .lying')) bad.push([id, got, want]); closeModal('modal-paywall'); } return bad; }, paid.filter(p => p.id !== 'volleyball_51_rotation').map(p => p.id));
  same(wrong, [], 'not the play, or not its step'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('"Open the drawing, free" brings the play to the board from the list, the board and a page, and overwrites nothing for good', async () => {
  for (const size of ['small phone on its side', 'iPhone', 'computer']) for (const from of ['community', 'board', 'page']) { const { ctx, page } = await open(size, '/app?court=basketball_half', { choice: 'yes' }); if (from === 'community') await list(page, 'Basketball'); if (from === 'board') await page.evaluate(id => loadCommunityPlay(_libraryPlays().find(p => p.id === id)), PRO_PLAY);
    await page.evaluate(([id, p]) => watchPlay(id, p), [PRO_PLAY, from]); const b = page.locator('#pw-drawing'); await b.waitFor(); await b.scrollIntoViewIfNeeded(); const r = await b.boundingBox(); assert(r.height >= 44 && r.x >= 0 && r.x + r.width <= SCREENS[size][0], JSON.stringify(r)); await b.click(); await page.waitForTimeout(250);
    same([await page.evaluate(() => state.readyPlay?.name), await page.evaluate(() => [...document.querySelectorAll('.modal-backdrop.open, #community-library-modal.open, #watch-window.open')].map(m => m.id)), await page.evaluate(() => state.objects.length), await page.evaluate(() => !!animInterval)], [byId(PRO_PLAY).name, [], byId(PRO_PLAY).objects.length, false], `${size}, ${from}`); same((await events(page, 'button_use')).map(e => e.button), ['open_drawing'], 'counted'); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
test('the longest first sentences leave the trial button and its card line on the first screen', async () => {
  for (const size of ['small Android', 'iPhone']) { const { ctx, page } = await open(size, '/app?court=basketball_half'), low = []; for (const p of paid.filter(p => p.id !== ROTATION)) { await page.evaluate(id => askToWatch(id, 'board'), p.id); await page.waitForFunction(() => document.querySelector('.pw-step').textContent); const at = await page.locator('.pw-card-line').evaluate(e => e.getBoundingClientRect().bottom); if (at > SCREENS[size][1]) low.push(`${p.id} ${Math.round(at)}`); await page.evaluate(() => closeModal('modal-paywall')); } same(low, [], size); await ctx.close(); }
});
test('inside Instagram, with the cookie question open, the trial button and the whole line about the card are on the first screen', async () => {
  SCREENS.Instagram = [390, 560]; const { ctx, page } = await open('Instagram', '/app?court=basketball_half', { storage: { courtdraw_privacy_choice: '' } }), low = []; await page.locator('#pc-bar').waitFor();
  for (const p of paid.filter(p => p.id !== ROTATION)) { await page.evaluate(id => askToWatch(id, 'board'), p.id); await page.waitForFunction(() => document.querySelector('.pw-step').textContent); const at = await page.locator('.pw-card-line').evaluate(e => e.getBoundingClientRect().bottom); if (at > 556) low.push(`${p.id} ${Math.round(at)}`); await page.evaluate(() => closeModal('modal-paywall')); }
  same(low, [], 'too low'); await page.evaluate(id => askToWatch(id, 'board'), PRO_PLAY); await page.locator('#modal-paywall .modal-body').evaluate(b => { b.scrollTop = 200; }); await page.locator('#modal-paywall .modal-close').tap(); same(await isOpen(page, 'modal-paywall'), false, 'the X'); await ctx.close();
});
test('without movement, and when the page of the play does not load, the Pro window shows the still drawing and says nothing of steps', async () => {
  for (const how of ['still', 'no connection']) { const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { still: how === 'still' }); if (how !== 'still') await ctx.route('**/plays/basketball/**', r => r.abort()); await page.evaluate(id => askToWatch(id, 'board'), PRO_PLAY); await page.waitForTimeout(1200);
    same([await page.locator('.pw-back > svg').count(), await page.textContent('.pw-step'), await page.textContent('#paywall-hero-title')], [1, '', `Watch “${byId(PRO_PLAY).name}” Move`], how); const at = await page.innerHTML('.pw-back'); await page.waitForTimeout(900); same(await page.innerHTML('.pw-back') === at, true, `${how}: it moves`); await ctx.close(); }
});
test('closing it leads back to the list, and the next paywall has no play behind it', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await list(page, 'Tennis'); await page.locator('.comm-card', { hasText: byId('tennis_approach_volley').name }).locator('.comm-steps').click(); await page.waitForFunction(() => document.querySelector('.pw-back [data-ball]')); await page.click('#modal-paywall .modal-close'); same([await isOpen(page, 'community-library-modal'), await page.locator('.pw-back > svg').count()], [true, 0], 'closed');
  await page.evaluate(() => { closeCommunityLibrary(); openPaywall('', 'header'); }); await page.waitForTimeout(400); same([await page.locator('.pw-back > svg').count(), await page.locator('#pw-free').isVisible()], [0, false], 'another paywall'); await ctx.close();
});
test('the free one of the volleyball rotations opens its page', async () => {
  const { ctx, page } = await open('computer', '/app?court=volleyball'); await page.evaluate(() => watchPlay('volleyball_double_block', 'board')); const a = page.locator('#pw-free a'); same([await a.getAttribute('href'), await a.getAttribute('target')], [pageOf(ROTATION), '_blank'], 'the rotations'); await ctx.close();
});
test('the play button of the board has the same rule', async () => {
  for (const [id, plan, moves] of [[FREE_PLAY, '', true], [PRO_PLAY, '', false], [PRO_PLAY, 'isPro', true], [PRO_PLAY, 'isClub', true]]) { const { ctx, page } = await open('computer', '/app?court=basketball_half', { plan, choice: 'yes' }); await page.evaluate(id => loadCommunityPlay(_libraryPlays().find(p => p.id === id)), id); await page.click('#btn-play-anim'); await page.waitForTimeout(250);
    same([await isOpen(page, 'watch-window'), await isOpen(page, 'modal-paywall')], [moves, !moves], `${id} ${plan}`); if (moves) { await page.waitForTimeout(1200); same(await events(page, 'play_watched'), [{ play_id: id, access: isFree(byId(id)) ? 'free' : 'pro', place: 'board' }], 'counted'); } await ctx.close(); }
});
test('there is no way around it: every Pro play, every place, and the small moving pictures', async () => {
  const { ctx, page } = await open('computer', '/app?court=basketball_half'); for (const p of paid) { await page.evaluate(id => watchPlay(id, 'community'), p.id); same([await isOpen(page, 'watch-window'), await isOpen(page, 'modal-paywall')], [false, true], p.id); await page.evaluate(() => { _backToList = false; closeModal('modal-paywall'); }); }
  const asked = []; page.on('request', r => { if (r.url().includes('/plays/')) asked.push(new URL(r.url()).pathname); }); for (const c of await page.evaluate(() => COURTS.map(c => c.id))) await page.evaluate(c => moveIn(document.querySelector('#modal-paywall .pw-play'), c), c); await page.waitForTimeout(300); same(asked.filter(a => !FREE_MOVES.some(id => pageOf(id) === a)), [], 'a Pro play moves in a small picture'); await ctx.close();
});
test('a Pro play sent by link opens as the drawing', async () => {
  const p = byId(PRO_PLAY), { ctx, page } = await open('computer', '/app#s=' + Buffer.from(encodeURIComponent(JSON.stringify({ courtId: p.courtId, objects: p.objects, tokens: p.tokens, name: p.name }))).toString('base64')); same(await page.evaluate(() => state.objects.length), p.objects.length, 'the drawing'); await page.click('#btn-play-anim'); await page.waitForTimeout(200); same([await isOpen(page, 'watch-window'), await runs(page)], [false, false], 'it moves'); await ctx.close();
});
test('opening a Pro play on the board stays free, and Pro sees all of them move', async () => {
  const { ctx, page } = await open('computer', '/app?court=basketball_half'); await list(page, 'Basketball'); await page.locator('.comm-card', { hasText: 'Horns Set' }).locator('.comm-card-open').click(); same([await page.evaluate(() => state.readyPlay?.name), await isOpen(page, 'modal-paywall')], ['Horns Set', false], 'on the board'); await page.evaluate(() => { state.isPro = true; }); await page.evaluate(id => watchPlay(id, 'community'), PRO_PLAY); assert(await isOpen(page, 'watch-window'), 'Pro'); await ctx.close();
});
test('the paywall: watching all plays comes right after the courts', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); const tiles = () => page.locator('#modal-paywall .pw-cell:visible').evaluateAll(l => l.map(e => e.dataset.feature)); await page.evaluate(() => openPaywall('', 'header')); same((await tiles()).slice(0, 3), ['courts', 'watch', 'animation'], 'the order'); same((await page.locator('[data-feature="watch"]').innerText()).replace(/\s+/g, ' ').trim(), `✓ 👀 Watch all ${LIBRARY.length} plays move at least five in every sport, new ones added regularly`, 'the words');
  await page.evaluate(id => { closeModal('modal-paywall'); watchPlay(id, 'board'); }, PRO_PLAY); same((await tiles()).slice(0, 3), ['watch', 'courts', 'animation'], 'from a play'); await ctx.close();
});
test('a play page counts a free play once, after consent only', async () => {
  for (const choice of ['yes', 'no']) for (const id of [FREE_PLAY, ROTATION]) { const { ctx, page } = await open('computer', pageOf(id), { choice }); if (id === ROTATION) { await page.click('#rot-next'); await page.click('#rot-next'); } else await page.waitForTimeout(1500); const sent = await page.evaluate(() => (window.dataLayer || []).map(a => [...a]).filter(a => a[1] === 'play_watched').map(a => a[2])); same(sent, [{ play_id: id, access: 'free', place: 'page' }], `${id} ${choice}`); await ctx.close(); }
});

// ── The words ──
const N = String(LIBRARY.length), FREE = `Watch 2 plays in each of ${SPORTS_OF.length} sports move, step by step`, PRO = `Watch all ${N} plays move, step by step`;
test('no text says that all plays move for free', () => {
  const wrong = [/every play move[^.]*free/i, /\b(all \d+|\d+)( ready-made)? plays?\b(?! in each of)[^.]*(move|watch)[^.]*\bfree\b(?! (to open|plan))/i, /free to open and to watch/i, /watch them move[^.]*free/i, /six moves, step by step, free/i, /plays to watch, step by step/i, /watch all \d+ plays move[^.]*free/i, /\bfree plan\b[^.;]*\ball \d+ plays move/i];
  for (const f of files()) { const t = words(read(f)); for (const re of wrong) for (const s of t.split(/(?<=[.!?])\s/)) { const m = s.match(re); assert(!m, `${f}: ${m?.[0].slice(0, 160)}`); } }
});
test('Free says two in every sport, Pro says all, in every table, right after the courts', () => {
  const lists = h => [...h.matchAll(/<ul>([\s\S]*?)<\/ul>/g)].map(m => [...m[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(x => x[1].trim()));
  for (const f of ['index.html', 'basketball-tactics-board/index.html', 'football-tactics-board/index.html', 'pe-teachers/index.html']) { const l = lists(read(f)), free = l.filter(x => x.includes(FREE)), pro = l.filter(x => x.includes(PRO)); same([free.length, pro.length], [1, 1], f); assert(/^All \d+ courts/.test(pro[0][0]) && pro[0][1] === PRO, `${f}: ${pro[0]}`); assert(free[0].some(x => /saved plays/.test(x)) && !free[0].includes(PRO), f); }
  const account = read('index.html').match(/const PLAN_CONFIG = \{[\s\S]*?club: \{/)[0].split('pro: {'); assert(account[0].includes(FREE) && !account[0].includes(PRO) && account[1].includes(PRO), 'the list of who is signed in');
});
test('no table gives the free plan all plays, and none says "every sport" where a sport has no plays', () => {
  for (const f of files()) { const h = read(f); for (const m of h.matchAll(/<tr><td>([^<]*(?:Watch|move)[^<]*)<\/td><td>([^<]*)<\/td>/g)) assert(!/^(Yes|✓|All)/.test(m[2]) || !/plays?/.test(m[1]), `${f}: ${m[0]}`); assert(!/plays in every sport move/.test(words(h)), f); }
  assert(read('guides/free-vs-pro-tactics-board-comparison/index.html').includes(`<tr><td>Watch ready-made plays move, step by step</td><td>2 plays in each of ${SPORTS_OF.length} sports</td><td>All ${N} plays</td></tr>`), 'the guide');
});
test('the pages with ads say what is free among their own plays', () => {
  const ids = f => [...new Set([...read(f).match(/<section class="sp-section sp-plays">[\s\S]*?<\/section>/)[0].matchAll(/\/app\?play=(\w+)/g)].map(m => m[1]))], line = f => read(f).match(/<section class="sp-section sp-plays">[\s\S]*?<p>([^<]*)/)[1];
  same(ids('pe-teachers/index.html').every(id => FREE_MOVES.includes(id)), true, 'the six for PE'); assert(/Watch these six plays move/.test(line('pe-teachers/index.html')), 'PE'); same(ids('football-tactics-board/index.html').filter(id => FREE_MOVES.includes(id)).length, 2, 'football'); assert(/two of them move/i.test(line('football-tactics-board/index.html')), line('football-tactics-board/index.html')); assert(!/move/i.test(line('basketball-tactics-board/index.html')), 'basketball');
  for (const f of ['index.html', 'basketball-tactics-board/index.html', 'football-tactics-board/index.html']) assert(FREE_MOVES.includes(read(f).match(/"play":"(\w+)"/)[1]), `${f}: a Pro play moves at the top`);
});
test('a sport with only its two free plays does not say that Pro moves more of them', () => {
  for (const sport of new Set(LIBRARY.map(p => p.sport))) { const own = LIBRARY.filter(p => p.sport === sport), html = read(`${sport === 'Rugby' ? 'rugby-union' : sport.toLowerCase().replace(/ /g, '-')}-tactics-board/index.html`), said = (html.match(/<section class="sp-section sp-plays">[\s\S]*?<\/section>/) || [''])[0];
    if (own.length === own.filter(p => FREE_MOVES.includes(p.id)).length) assert(/Open both plays free and watch them move, step by step\./.test(said) && !/watch \d+ of them|watch them all/.test(said), `${sport}: ${said.slice(0, 400)}`); else assert(!/both plays free/.test(said), sport); }
});
test('the free numbers in the texts are counted too', async () => {
  const { counted } = await import(pathToFileURL(path.join(ROOT, 'scripts/sync-plays.mjs')).href); const some = LIBRARY.filter(p => p.sport !== 'Tennis').slice(0, 40).filter(p => p.sport === 'Football' || p.sport === 'Basketball'), three = [...FREE_MOVES, 'football_build_up', 'basketball_horns'];
  same(counted('Watch 2 plays in each of 14 sports move, 28 of them move free', LIBRARY), `Watch 2 plays in each of ${SPORTS_OF.length} sports move, ${FREE_MOVES.length} of them move free`, 'today'); same(counted('Watch 2 plays in each of 14 sports move, 28 of them move free', some, three), 'Watch 3 plays in each of 2 sports move, 6 of them move free', 'another day'); let threw = false; try { counted('Watch 2 plays in each of 14 sports move', LIBRARY, FREE_MOVES.slice(1)); } catch { threw = true; } assert(threw, 'a sport with fewer');
});

test('on a play page the way into the app carries the Pro mark for a Pro play, a free one has none', async () => {
  for (const [id, free] of [['basketball_horns', false], ['football_corner_near_post', false], ['basketball_pick_and_roll', true], ['volleyball_51_rotation', true]]) for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer']) { const { ctx, page } = await open(size, pageOf(id));
    const mark = page.locator('main .pl-pro'); same(await mark.count(), free ? 0 : 1, `${id}: marks`); if (!free) { same([await mark.innerText(), await page.locator('#pl-watch').getAttribute('aria-label')], ['Pro', 'Watch it move in CourtDraw, part of Pro'], 'its words'); const [m, b] = [await mark.boundingBox(), await page.locator('#pl-watch').boundingBox()]; assert(m.x > b.x && m.x + m.width < b.x + b.width && m.y > b.y && m.y + m.height < b.y + b.height && b.x + b.width <= SCREENS[size][0] && b.height <= 50, `${id} ${size}: ${JSON.stringify([m, b])}`); } await ctx.close(); }
});
test('the button on the pages of the sports opens the free play, and it moves, without an account', async () => {
  for (const id of ['basketball_pick_and_roll', 'football_overlap_left', 'padel_lob_take_net']) { const { ctx, page } = await open('iPhone', `/app?play=${id}&watch=1`); await page.locator('#watch-window.open').waitFor(); await page.waitForFunction(() => document.querySelector('#watch-window svg, #watch-window canvas')); assert(!await page.locator('#modal-paywall.open').count(), `${id}: it asks for Pro`); assert((await page.locator('#watch-window').innerText()).includes(byId(id).name), id); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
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
      try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
