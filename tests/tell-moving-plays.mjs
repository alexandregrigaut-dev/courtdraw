// The website and the app tell coaches about the plays that move. Free: watch all
// our plays move, step by step. Pro: animate your own plays. The words of the
// plans, the play at the top of the homepage, the preview, the paywall that is
// opened from it, the line in the play window and the mark on the Community button.
//
// Chromium and WebKit, the pages from this folder, Firebase replaced by a stub.
//
// Run: node tests/tell-moving-plays.mjs [part of a test name]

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
const { WATCH, ANIMATE, OWN } = await import(pathToFileURL(path.join(ROOT, 'scripts/plan-words.mjs')));
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), NUMBER = String(require(path.join(ROOT, 'tactics-library.js')).length), watch = WATCH.replace(/\d+/, NUMBER);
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
const upTo = async (page, what, ms) => page.waitForFunction(what, null, { timeout: ms, polling: 50 });

// ── The words ──
const TABLES = ['index.html', 'basketball-tactics-board/index.html', 'football-tactics-board/index.html', 'pe-teachers/index.html'];
test('the Free list says watch, the Pro list says animate, with the same words in every table', () => {
  for (const f of TABLES) { const lists = [...read(f).matchAll(/<ul[^>]*>([\s\S]*?)<\/ul>/g)].map(m => m[1]), free = lists.find(l => /3 saved plays/.test(l)), pro = lists.find(l => /Unlimited save/.test(l));
    assert(free.includes(`<li>${watch}</li>`) && !free.includes(ANIMATE), `${f}, Free: ${free}`); assert(pro.includes(`<li>${ANIMATE}</li>`) && !pro.includes(watch), `${f}, Pro: ${pro}`); }
  const plans = read('index.html').match(/const PLAN_CONFIG = \{[\s\S]*?clubMember/)[0], [, free, pro] = plans.match(/free: \{[\s\S]*?features: \[(.*?)\][\s\S]*?pro: \{[\s\S]*?features: \[(.*?)\]/);
  assert(free.includes(`'${watch}'`) && pro.includes(`'${ANIMATE}'`), 'the list for signed-in people');
  const guide = read('guides/free-vs-pro-tactics-board-comparison/index.html'); assert(guide.includes(`<tr><td>${watch}</td><td>Yes</td><td>Yes</td></tr>`) && /<tr><td>Animate your own plays<\/td><td>—<\/td><td>Up to 5 steps<\/td><\/tr>/.test(guide), 'the table of the guide');
});
test('the questions and their data say the same', () => {
  const html = read('index.html'), text = html.match(/<summary>What is free\?<\/summary><p>(.*?)<\/p>/)[1]; assert(text.includes(`${NUMBER} plays move, step by step`), text);
  const data = JSON.parse(html.match(/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(g => g['@type'] === 'FAQPage').mainEntity.find(q => q.name === 'What is free?').acceptedAnswer.text; same(data, text, 'the data');
});
test('no page says any more that animation as such is Pro', () => {
  const wrong = [], walk = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).forEach(f => { const at = path.join(dir, f.name); if (/^(node_modules|tests|netlify|match-day|\.)/.test(f.name)) return; if (f.isDirectory()) return walk(at); if (!/\.(html|txt|py|js|mjs)$/.test(f.name)) return;
    for (const m of read(at).matchAll(/plays in several (steps|phases)|animated phases|phase animation|multi-phase animation|phases and animation|animate it in phases|animated playback/gi)) wrong.push(`${at}: ${m[0]}`); });
  walk('.'); assert(!wrong.length, `${wrong.length}: ${[...new Set(wrong)].slice(0, 12).join(' | ')}`);
});
test('every page of a sport uses the short words', () => {
  const pages = fs.readdirSync(ROOT).filter(d => /-tactics-board$/.test(d) && !/^(basketball|football|5-a-side)-/.test(d)); assert(pages.length > 28, `${pages.length} pages`);
  for (const p of pages) assert(read(`${p}/index.html`).includes(`With Pro you ${ANIMATE[0].toLowerCase()}${ANIMATE.slice(1)}.`), p);
});
test('the number in the new words is counted too', async () => {
  const { counted } = await import(pathToFileURL(path.join(ROOT, 'scripts/sync-plays.mjs'))), few = Array.from({ length: 7 }, (_, i) => ({ sport: `s${i % 3}` }));
  same(counted('Watch 60 Plays Move. Watch all 60 plays move. Free in 14 sports. All 33 sports, 3 plays.', few), 'Watch 7 Plays Move. Watch all 7 plays move. Free in 3 sports. All 33 sports, 3 plays.', 'counted');
});

// ── The homepage ──
test('the homepage leads to the plays that move', async () => {
  const { ctx, page } = await open('iPhone', '/'), part = page.locator('#plays');
  same(await part.locator('h2').textContent(), `Watch ${NUMBER} Plays Move, Step by Step`, 'the heading');
  same(await part.locator('.container > p').first().textContent(), 'Free in 14 sports. Watch a play, read each step, then put it on your board.', 'the line');
  const cards = await part.locator('a.play').evaluateAll(all => all.map(a => { const m = a.querySelector('.go').getBoundingClientRect(), i = a.querySelector('img').getBoundingClientRect(); return [a.getAttribute('href'), m.width >= 28 && m.top >= i.bottom && m.right <= i.right && ['strong', 'span'].every(q => { const t = document.createRange(); t.selectNodeContents(a.querySelector(q)); return [...t.getClientRects()].every(b => b.right <= m.left || b.bottom <= m.top); })]; }));
  assert(cards.length === 6 && cards.every(([href, mark]) => mark && fs.existsSync(path.join(ROOT, href, 'index.html')) && read(`${href}index.html`).includes('id="pl-moves"')), JSON.stringify(cards)); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
const hero = page => page.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return { top: b.top + scrollY, height: b.height, left: b.left, right: b.right }; }, svg = [...document.querySelectorAll('.hero svg[data-moves]')].find(s => s.getClientRects().length), says = [...document.querySelectorAll('.hero-say p')], now = says.filter(p => getComputedStyle(p).visibility === 'visible'), b = document.getElementById('hero-again');
  return { h1: r(document.querySelector('.hero h1')), cta: r(document.querySelector('.hero .btn-primary')), svg: r(svg), say: r(document.querySelector('.hero-say')), now: now.map(p => p.textContent), all: says.map(p => p.textContent), again: getComputedStyle(b).visibility === 'visible' ? b.textContent.trim() : '', button: r(b), below: r(document.querySelector('.pick')).top, at: [...svg.querySelectorAll('[data-t]')].map(g => g.getAttribute('transform') || '') }; });
const PLAY = () => JSON.parse(document.getElementById('hero-moves').textContent);
for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer']) test(`${size}: the play at the top moves once, sentence by sentence, and nothing jumps`, async () => {
  const { ctx, page } = await open(size, '/'); await page.locator('.hero .picture').scrollIntoViewIfNeeded(); await page.evaluate(() => { const b = document.querySelector('.hero .picture').getBoundingClientRect(); scrollBy({ top: b.top - 70, behavior: 'instant' }); });
  const seen = [], first = await hero(page); let last;
  for (const end = Date.now() + 25000; Date.now() < end;) { const h = last = await hero(page); for (const k of ['h1', 'cta', 'svg', 'say', 'button', 'below']) same(h[k], first[k], `${k} jumps`); if (h.now.length && h.now[0] !== seen.at(-1)) seen.push(h.now[0]); if (h.again) break; await page.waitForTimeout(120); }
  same(seen, last.all, 'the sentences'); same(last.again, '▶ Play again', 'the button'); assert(new Set(last.at).size > 2, 'nobody moved'); assert(last.say.left >= 0 && last.say.right <= SCREENS[size][0] && last.button.height >= 44, JSON.stringify(last.say));
  await page.waitForTimeout(1500); same((await hero(page)).again, '▶ Play again', 'it runs once'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('on wide screens the sentence and the button lie on none of the devices', async () => {
  for (const size of ['iPad', 'computer', [1024, 768], [700, 900]]) { const { ctx, page } = await open(typeof size === 'string' ? size : 'computer', '/', { still: true }); if (typeof size !== 'string') await page.setViewportSize({ width: size[0], height: size[1] }); await page.waitForFunction(() => document.querySelector('.hero .picture.ready'));
    const bad = await page.evaluate(() => { const r = e => e.getBoundingClientRect(), out = [], all = [...document.querySelectorAll('.hero-say p, #hero-again')]; for (const e of all) { const t = document.createRange(); t.selectNodeContents(e); const a = e.id ? r(e) : r(t); for (const d of document.querySelectorAll('.three > div')) { const b = r(d); if (a.left < b.right && b.left < a.right && a.top < b.bottom + (d.className === 'laptop' ? 12 : 0) && b.top < a.bottom) out.push(`"${e.textContent.slice(0, 20)}" on the ${d.className}: ${Math.round(a.top)} < ${Math.round(b.bottom)}`); } } return out; });
    assert(!bad.length, `${size}: ${bad.join(' | ')}`); await ctx.close(); }
});
test('its sentences are the ones of the page of the play', async () => {
  const { ctx, page } = await open('computer', '/'), want = [...read('plays/basketball/pick-and-roll/index.html').matchAll(/<li data-b="(\d)">([^<]*)</g)].map(m => m[2]); await page.waitForTimeout(300);
  same((await hero(page)).all.join(' ').replace(/\d /g, ''), want.join(' '), 'the sentences'); await ctx.close();
});
test('the motion comes after the page: no script for it before the page has loaded', async () => {
  const { ctx, page } = await open('iPhone', '/'); await page.waitForFunction(() => window.playMotion); const [start, loaded] = await page.evaluate(() => [performance.getEntriesByName(new URL('/src/play-motion.js', location).href)[0].startTime, performance.getEntriesByType('navigation')[0].loadEventStart]);
  assert(start >= loaded, `${start} before ${loaded}`); await ctx.close();
});
test('with reduced motion it is a picture with a Play button', async () => {
  const { ctx, page } = await open('iPhone', '/', { still: true }); await page.waitForFunction(() => document.querySelector('.hero .picture.ready')); await page.locator('.hero-say').scrollIntoViewIfNeeded(); await page.waitForTimeout(1500); const a = await hero(page); same(a.again, '▶ Play', 'the button'); assert(new Set(a.at).size === 1, 'it moved');
  await page.locator('#hero-again').tap(); await page.waitForTimeout(1500); assert(new Set((await hero(page)).at).size > 1, 'Play does nothing'); await ctx.close();
});
test('without JavaScript, and when the motion does not load, it is a picture without a button', async () => {
  for (const o of [{ js: false }, { before: c => c.route(/play-motion\.js/, r => r.abort()) }]) { const { ctx, page } = await open('iPhone', '/', o); await page.waitForTimeout(700); assert(await page.locator('.hero svg[data-moves]').first().isVisible() && !await page.locator('#hero-again').isVisible(), 'the button'); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
test('"Play again" on the homepage is counted, and only by a press', async () => {
  const { ctx, page } = await open('iPhone', '/', { still: true, choice: 'yes' }); await page.waitForFunction(() => document.querySelector('.hero .picture.ready')); same(await events(page, 'home_play_again'), [], 'before'); await page.locator('#hero-again').tap(); same(await events(page, 'home_play_again'), [{ play_id: 'basketball_pick_and_roll' }], 'after'); await ctx.close();
});

// ── The app ──
const TITLE = 'Animate Your Own Plays', TEXT = 'Draw your play in up to 5 steps and watch it run. Show it to your team on your phone, tablet or computer.';
const own = page => page.evaluate(() => { const p = state.tokenPositions[1].pct; p[0] += .04; renderTokensFromState(); });
const preview = page => page.evaluate(() => { const m = document.getElementById('modal-feature-preview'), s = m.querySelector('.fp-play svg'), g = s && [...s.querySelectorAll('[data-t]')].map(x => x.getAttribute('transform')); return { open: m.classList.contains('open'), title: document.getElementById('fp-title').textContent, text: document.getElementById('fp-desc').textContent, icon: !!document.getElementById('fp-icon').getClientRects().length, svg: !!s && s.getBoundingClientRect().width > 100, at: g }; });
for (const [way, act, source] of [['the play button', () => toggleAnimation(), 'feature:animation'], ['"+ Phase"', () => addPhase(), 'phase_animation']]) test(`${way} of a free coach opens a play that moves, then the paywall about animation`, async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await own(page); await page.evaluate(act); await page.waitForFunction(() => document.querySelector('.fp-play svg'));
  const a = await preview(page); same([a.open, a.title, a.text, a.icon, a.svg], [true, TITLE, TEXT, false, true], 'the preview'); await page.waitForTimeout(1300); assert(JSON.stringify((await preview(page)).at) !== JSON.stringify(a.at), 'it does not move');
  await page.locator('#modal-feature-preview .fp-cta').tap(); await page.waitForFunction(() => document.getElementById('modal-paywall').classList.contains('open')); same((await events(page, 'paywall_shown')).map(e => e.source), [source], 'the source');
  same(await page.textContent('#paywall-hero-title'), TITLE, 'the headline'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
const tiles = page => page.evaluate(() => { const all = [...document.querySelectorAll('#modal-paywall .pw-cell')].map(c => { const b = c.getBoundingClientRect(); return { name: c.querySelector('.pw-feat').innerText.trim(), wide: b.width > c.parentNode.getBoundingClientRect().width * .8, top: b.top, left: b.left }; }); return all.sort((a, b) => a.top - b.top || a.left - b.left).map(c => (c.wide ? 'WIDE ' : '') + c.name); });
test('from there "Animate your own plays" is the second large tile; every other paywall is as it was', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'), rest = ['Clean export', 'Video & Photo overlay', 'Training Sessions', 'Publish to the library'];
  await page.evaluate(() => { showFeaturePreview('animation'); skipFeaturePreview(); }); same(await tiles(page), ['WIDE 🏟 All 38 courts unlocked', 'WIDE ▶️ Animate your own plays', 'Unlimited saves', ...rest], 'from the preview');
  for (const act of [() => openPaywall('x', 'save_cap'), () => openCourtPaywall('Basketball')]) { await page.evaluate(() => closeModal('modal-paywall')); await page.evaluate(act); same(await tiles(page), ['WIDE 🏟 All 38 courts unlocked', 'Unlimited saves', 'Animate your own plays', ...rest], 'another paywall'); assert(await page.textContent('#paywall-hero-title') !== TITLE, 'the headline stays'); }
  await ctx.close();
});
for (const theme of ['dark', 'light']) test(`the preview and its paywall fit every screen, ${theme}`, async () => {
  for (const size of Object.keys(SCREENS)) { const { ctx, page } = await open(size, '/app?court=basketball_half', { theme }); await page.evaluate(() => showFeaturePreview('animation')); await page.waitForFunction(() => document.querySelector('.fp-play svg')); await page.waitForTimeout(250);
    const bad = await page.evaluate(() => { const out = [], m = document.getElementById('modal-feature-preview'); for (const q of ['.modal-close', '.fp-play svg', '#fp-title', '#fp-desc', '.fp-cta']) { const b = m.querySelector(q).getBoundingClientRect(); if (!b.width || b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) out.push(`${q} ${JSON.stringify(b)}`); } return out; }); assert(!bad.length, `${size}: ${bad.join(' | ')}`);
    await page.evaluate(() => skipFeaturePreview()); await page.waitForTimeout(250); const wide = await page.evaluate(() => [...document.querySelectorAll('#modal-paywall .modal-sheet, #modal-paywall .pw-cell, #paywall-hero-title')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + .5).map(e => e.className || e.id)); assert(!wide.length, `${size}: too wide: ${wide}`); await ctx.close(); }
});
test('a press on the moving play stops it, another one lets it go on; reduced motion starts still', async () => {
  const at = async p => JSON.stringify((await preview(p)).at), go = async still => { const o = await open('computer', '/app?court=basketball_half', { still }); await o.page.evaluate(() => showFeaturePreview('phases')); await o.page.waitForFunction(() => document.querySelector('.fp-play svg')); return o; };
  let { ctx, page } = await go(false); const b = page.locator('.fp-play'); await page.waitForTimeout(900); same(await b.getAttribute('aria-label'), 'Pause', 'its name'); await b.click(); const a = await at(page); await page.waitForTimeout(500); same(await at(page), a, 'it goes on'); same(await b.getAttribute('aria-label'), 'Play', 'its name'); await b.click(); await page.waitForTimeout(500); assert(await at(page) !== a, 'it stays'); await ctx.close();
  ({ ctx, page } = await go(true)); const c = await at(page); await page.waitForTimeout(1200); same(await at(page), c, 'it moves by itself'); await ctx.close();
});
test('without a connection the preview shows its icon, and nothing breaks', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { before: c => c.route(/\/plays\//, r => r.abort()) }); await page.evaluate(() => showFeaturePreview('animation')); await page.waitForTimeout(500); const a = await preview(page); same([a.open, a.title, a.icon], [true, TITLE, true], 'the preview'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('the other previews are as they were', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await page.evaluate(() => showFeaturePreview('animation')); await page.waitForFunction(() => document.querySelector('.fp-play svg')); await page.evaluate(() => { closeModal('modal-feature-preview'); showFeaturePreview('video', 'x'); });
  const a = await preview(page); same([a.title, a.icon, a.svg], ['Video & Photo Overlay', true, false], 'video'); await page.evaluate(() => skipFeaturePreview()); same(await page.textContent('#paywall-hero-title'), 'Unlock Everything', 'its paywall'); await ctx.close();
});
const LINE = `${OWN} with Pro`, line = page => page.locator('.ww-pro');
const over = page => page.waitForFunction(() => /again/.test(document.getElementById('ww-play').textContent), null, { timeout: 30000 });
test('the play window: after the last step, and only then, one quiet line for free coaches', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { still: true }); await page.evaluate(() => watchPlay('basketball_pick_and_roll', 'community')); await page.waitForFunction(() => document.querySelector('.ww-stage svg')); const box = await page.locator('.ww-stage > svg').boundingBox();
  for (let i = 0; i < 4; i++) { assert(!await line(page).isVisible(), `before step ${i + 1}`); await page.tap('#ww-next'); } await over(page); assert(await line(page).isVisible(), 'after the last step'); same(await line(page).textContent(), LINE, 'its words'); same(await page.locator('.ww-stage > svg').boundingBox(), box, 'the court moves');
  await page.tap('#ww-back'); assert(!await line(page).isVisible(), 'after a step back'); await page.tap('#ww-play'); await page.waitForTimeout(200); assert(!await line(page).isVisible(), 'while it plays'); await ctx.close();
});
test('Pro and Club never see it, and have no empty room for it', async () => {
  for (const plan of ['isPro', 'isClub']) { const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { still: true, plan }); await page.evaluate(() => watchPlay('basketball_pick_and_roll', 'community')); await page.waitForFunction(() => document.querySelector('.ww-stage svg')); for (let i = 0; i < 4; i++) await page.tap('#ww-next'); await over(page); assert(!await page.evaluate(() => document.querySelector('.ww-pro').getClientRects().length), plan); await ctx.close(); }
});
test('the line opens the preview, the preview the paywall, and closing them leads back to the list', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { still: true }); await page.evaluate(() => openCommunityLibrary()); await page.waitForTimeout(300); await page.evaluate(() => { commLibState.sport = 'All'; renderCommunityGrid(); document.getElementById('community-lib-grid').scrollTop = 700; });
  const list = () => page.evaluate(() => [document.getElementById('community-library-modal').classList.contains('open'), Math.round(document.getElementById('community-lib-grid').scrollTop), commLibState.sport]), before = await list(); assert(before[1] > 300, 'the list does not scroll');
  const ask = async () => { await page.evaluate(() => watchPlay('tennis_doubles_poach', 'community')); await page.waitForFunction(() => document.querySelector('.ww-stage svg')); while (!/again/.test(await page.textContent('#ww-play'))) await page.tap('#ww-next'); await line(page).tap(); assert(await page.locator('#fp-title').isVisible() && !await page.locator('.ww-box').isVisible(), 'the preview is not on top'); };
  await ask(); await page.locator('#modal-feature-preview .modal-close').tap(); same(await list(), before, 'the list after the preview');
  await ask(); await page.locator('#modal-feature-preview .fp-cta').tap(); same(await page.textContent('#paywall-hero-title'), TITLE, 'the paywall'); same((await events(page, 'paywall_shown')).map(e => e.source), ['play_window'], 'the source'); await page.locator('#modal-paywall .modal-close').tap(); same(await list(), before, 'the list after the paywall');
  await page.evaluate(() => { closeCommunityLibrary(); showFeaturePreview('animation'); closeModal('modal-feature-preview'); }); same((await list())[0], false, 'the list opens without being asked'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('the Community button says "New" until it has been opened once', async () => {
  for (const [size, theme] of [['iPhone', 'light'], ['computer', 'dark']]) { const { ctx, page } = await open(size, '/app?court=basketball_half', { theme }), b = page.locator('#btn-pro-library'), mark = () => page.evaluate(() => { const s = getComputedStyle(document.getElementById('btn-pro-library'), '::before').content; return s !== 'none' && s.replace(/"/g, ''); });
    same(await mark(), 'New', 'the mark'); assert(/new/i.test(await b.getAttribute('aria-label')), 'its name'); assert(!await page.evaluate(() => document.querySelector('.modal-backdrop.open, #community-library-modal.open')), 'something opened by itself');
    await page.evaluate(() => { openCommunityLibrary(); closeCommunityLibrary(); }); same(await mark(), false, 'after opening'); assert(!/new/i.test(await b.getAttribute('aria-label')), 'its name after'); await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); same(await mark(), false, 'the next time'); await ctx.close(); }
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
