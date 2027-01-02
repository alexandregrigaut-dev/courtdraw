// "Watch it step by step": the way from a card of the Community, in the app and on
// /community, to the moving play: in the app a window (tests/watch-window.mjs), on
// /community its page. Only for our own plays that have a page.
//
// The real pages in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/watch-steps.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, ({ '/app': 'courtdraw-app.html', '/community': 'community.html' })[u.pathname] || decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
// What the server sends: the plays of coaches.
const COACH = { id: 'coach-play', name: 'By a coach', authorName: 'coach_anna', sport: 'Table Tennis', courtId: 'table_tennis', objects: [], phases: [], currentPhase: 0, saveCount: 0,
  tokens: [{ team: 'blue', label: 'QB', pct: [0.4, 0.5] }, { team: 'ball', label: '', pct: [0.5, 0.5] }] };
// One coach uses the id of a play of ours: it is still a play of a coach.
const PLAYS = [COACH, { ...COACH, id: 'basketball_pick_and_roll', name: 'Horns of a coach' }];
const { PLAY_PAGES, pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const wordsOf = p => (p.id === 'volleyball_51_rotation' ? 'See all six rotations' : 'Watch it step by step');


let browser;
const SCREENS = { iPhone: [390, 664, true], 'Android phone': [412, 785, true], 'small phone': [360, 640, true], 'phone on its side': [750, 343, true], iPad: [820, 1106, true], computer: [1440, 900, false] };
async function open(address, { size = 'computer', storage = {}, choice = 'no' } = {}) {
  const [width, height, touch] = SCREENS[size];
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice, at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'american_football', ...storage });
  const asked = [];
  await ctx.route(u => u.origin !== BASE, r => { asked.push(r.request().url()); return r.abort(); });
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: PLAYS, total: PLAYS.length }) }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.goto(BASE + address);
  if (address.startsWith('/app')) await page.waitForFunction(() => document.querySelector('.player-token'));
  else await page.waitForFunction(() => document.querySelectorAll('.play-card').length > 5 && [...document.querySelectorAll('.play-card-name')].some(n => n.textContent === 'By a coach'));
  return { ctx, page, asked };
}
// The Community of the app, with the plays of one sport.
async function community(page, sport = 'All') {
  await page.evaluate(() => openCommunityLibrary());
  await page.waitForFunction(() => window.__communityPlays?.length);
  await page.waitForTimeout(250);
  await page.evaluate(s => { commLibState.sport = s; commLibState.page = 0; renderCommunityGrid(); }, sport);
}
const card = (page, name) => page.locator('.comm-card', { hasText: name }).first();
const events = page => page.evaluate(() => (window.dataLayer || []).map(a => [...a]).filter(a => a[0] === 'event' && a[1] === 'play_steps_open').map(a => a[2].play_id).join());

test('the list in the library file is the list of the pages, and nothing more', async () => {
  const text = fs.readFileSync(path.join(ROOT, 'tactics-library.js'), 'utf8'), win = {};
  new Function('window', 'module', text)(win, undefined);
  for (const p of LIBRARY) {
    const steps = win.stepsOf(p.id), page = PLAY_PAGES.find(x => x.id === p.id);
    assert(page ? steps.href === pageOf(p.id) && steps.words === wordsOf(p) : !steps, `${p.id}: ${JSON.stringify(steps)}`);
  }
  assert(PLAY_PAGES.length > 25 && PLAY_PAGES.every(p => LIBRARY.some(l => l.id === p.id)), 'a page without a play');
  assert(!win.stepsOf('constructor') && !win.stepsOf(undefined), 'an address for no play');
  const more = text.slice(text.lastIndexOf('\n];')).length; assert(more < 100 * PLAY_PAGES.length, `${more} bytes more`);
  // A new page gets its link when the file is made again, and a play without a page has none.
  const { build } = await import(path.join(ROOT, 'scripts/build-library.mjs')), some = PLAY_PAGES.find(p => p.id === 'football_give_and_go');
  for (const pages of [PLAY_PAGES, PLAY_PAGES.filter(p => p !== some)]) {
    const next = {}; new Function('window', 'module', build(fs.readFileSync(path.join(ROOT, 'scripts/library-plays.txt'), 'utf8'), pages))(next, undefined);
    assert(pages.includes(some) ? next.stepsOf(some.id).href === '/plays/football/give-and-go/' : !next.stepsOf(some.id), JSON.stringify(next.stepsOf(some.id)));
  }
});

test('app: every play with a page has the link, no other play has one', async () => {
  const { ctx, page } = await open('/app'); await community(page);
  const seen = [];
  for (let more = true; more;) {
    seen.push(...await page.$$eval('.comm-card', cs => cs.map(c => { const a = c.querySelectorAll('.comm-steps'); return { name: c.querySelector('.comm-card-name').textContent, by: c.querySelector('.comm-author').textContent, n: a.length, href: a[0]?.getAttribute('href'), words: a[0]?.querySelector('span').textContent, label: a[0]?.getAttribute('aria-label'), target: a[0]?.target, rel: a[0]?.rel }; })));
    more = await page.evaluate(() => { const b = document.querySelector('#community-lib-pagination .comm-pag-btn:last-child'); if (!b || b.disabled || getComputedStyle(document.getElementById('community-lib-pagination')).display === 'none') return false; b.click(); return true; });
  }
  assert(seen.length === LIBRARY.length + PLAYS.length, `${seen.length} cards`);
  for (const s of seen) {
    const play = s.by === 'CourtDraw Team' && LIBRARY.find(p => p.name === s.name && (pageOf(p.id) || null) === (s.href || null)), href = play && pageOf(play.id);
    assert(s.by === 'CourtDraw Team' ? play : true, `${s.name}: ${s.href}`);
    if (!href) { assert(!s.n, `${s.name} by ${s.by} has a link`); continue; }
    assert(s.n === 1 && s.words === wordsOf(play) && s.label.startsWith(s.words) && s.label.includes(s.name) && s.target === '_blank' && /noopener/.test(s.rel), JSON.stringify(s));
  }
  assert(seen.filter(s => s.n).length === PLAY_PAGES.length, `${seen.filter(s => s.n).length} links`);
  // The plays of the club are plays of coaches.
  await page.evaluate(() => { _commClubPlays = [{ id: 'basketball_horns', _source: 'club', name: 'Ours', sport: 'Basketball', courtId: 'basketball_half', objects: [], tokens: [] }]; commLibState.tab = 'club'; commLibState.sport = 'All'; commLibState.filter = 'All'; renderCommunityGrid(); });
  assert(await page.locator('.comm-card').count() === 1 && !await page.locator('.comm-steps').count(), 'a play of the club has a link');
  await ctx.close();
});

// "Which play is missing?": the way to tell us, an e-mail the coach writes, nothing else.
const MISSING = 'Which play is missing? Tell us your sport and the play, and we may draw it next.', MAIL = 'mailto:hello@courtdraw.app?subject=A%20play%20is%20missing';
test('/plays/ ends with the question which play is missing', async () => {
  for (const size of ['small phone', 'iPad', 'computer']) {
    const [width, height] = SCREENS[size], page = await browser.newPage({ viewport: { width, height } }); await page.route(u => u.origin !== BASE, r => r.abort()); await page.goto(BASE + '/plays/');
    const s = await page.evaluate(() => { const last = document.querySelector('main').innerText.trim().split('\n').pop(), a = [...document.querySelectorAll('main a[href^="mailto:"]')]; return { last, n: a.length, href: a[0]?.getAttribute('href'), forms: document.querySelectorAll('main form, main input').length, h: a[0]?.getBoundingClientRect().height, wide: document.documentElement.scrollWidth - innerWidth }; });
    assert(s.last === MISSING && s.n === 1 && s.href === MAIL && !s.forms && s.h >= 44 && s.wide <= 0, `${size}: ${JSON.stringify(s)}`); await page.close();
  }
});
for (const size of Object.keys(SCREENS)) test(`app, ${size}: the library ends with the same question, and nothing moves for it`, async () => {
  const { ctx, page } = await open('/app', { size }), line = page.locator('#community-library-modal .comm-missing');
  await community(page); assert(!await line.count(), 'on the first page already');
  await page.evaluate(() => { commLibState.page = 99; renderCommunityGrid(); });
  // The window grows a little while it opens: measured when it is there.
  await page.evaluate(() => Promise.all(document.getElementById('community-library-modal').getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))));
  const look = () => page.evaluate(() => { const grid = document.getElementById('community-lib-grid'), at = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].join(); }; grid.scrollTop = 0; return ['community-lib-header', 'community-lib-sport-tabs'].map(i => at(document.getElementById(i))).concat([...document.querySelectorAll('.comm-card')].map(at)).map(s => s.split(',').map(Number)); });
  const withIt = await look(); await line.evaluate(e => { e.style.display = 'none'; }); const without = await look(); await line.evaluate(e => { e.style.display = ''; });
  // The window is as high as its list: seen from its own top every card is where it was.
  const own = all => all.map(r => [r[0], r[1] - all[0][1], r[2], r[3]]), a1 = own(withIt), a2 = own(without);
  assert(a1.length > 2 && a1.length === a2.length && a1.every((r, i) => r.every((v, k) => Math.abs(v - a2[i][k]) < .6)), `${JSON.stringify(a1)} and ${JSON.stringify(a2)}`);
  const a = line.locator('a'); await a.scrollIntoViewIfNeeded();
  const s = await line.evaluate(e => { const a = e.querySelector('a'), r = a.getBoundingClientRect(), g = e.parentNode; return { words: e.innerText.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), last: g.lastElementChild === e, h: r.height, wide: g.scrollWidth - g.clientWidth, px: parseFloat(getComputedStyle(e).fontSize), hit: a.contains(document.elementFromPoint(r.left + 8, r.top + r.height / 2)) }; });
  assert(s.words === MISSING && s.href === MAIL && s.last && s.h >= 44 && s.wide <= 0 && s.px >= 12 && s.hit, JSON.stringify(s));
  // No play of this kind: there the question fits too. The plays of a club are its own.
  await page.evaluate(() => { commLibState.sport = 'Nothing'; commLibState.page = 0; renderCommunityGrid(); }); assert(await line.count() === 1, 'not under an empty list');
  await page.evaluate(() => { _commClubPlays = []; commLibState.tab = 'club'; commLibState.sport = 'All'; renderCommunityGrid(); }); assert(!await line.count(), 'in the plays of the club');
  await ctx.close();
});

for (const size of Object.keys(SCREENS)) test(`app, ${size}: a touch area of 44 px, nothing inside a button, and the cards in line`, async () => {
  const { ctx, page } = await open('/app', { size });
  for (const sport of ['Basketball', 'Volleyball', 'All']) {
    await community(page, sport);
    const bad = await page.evaluate(() => { const out = [], box = e => e.getBoundingClientRect(), cards = [...document.querySelectorAll('.comm-card')], grid = document.getElementById('community-lib-grid');
      if (grid.scrollWidth > grid.clientWidth) out.push('the list is too wide');
      for (const c of cards) { const name = c.querySelector('.comm-card-name').textContent, a = c.querySelector('.comm-steps'), k = box(c);
        if (c.closest('button,a,[role=button]') || c.querySelector('button button, button a, a button, a a, [role=button] a, [role=button] button')) out.push(name + ': one inside another');
        const beside = cards.filter(d => Math.abs(box(d).top - k.top) < 1); if (beside.some(d => Math.abs(box(d).bottom - k.bottom) > 1)) out.push(name + ': not as high as the card beside it');
        if (k.height > Math.max(...[...c.children].map(e => box(e).bottom)) - k.top + 40 && beside.length === 1) out.push(name + ': an empty card');
        if (!a) continue;
        const r = box(a), text = document.createRange(); text.selectNodeContents(a); const t = text.getBoundingClientRect(), line = parseFloat(getComputedStyle(a).fontSize);
        if (r.height < 44 || r.width < 44) out.push(`${name}: ${r.width} x ${r.height}`);
        if (r.left < k.left || r.right > k.right || r.bottom > k.bottom + .5) out.push(name + ': outside the card');
        if (t.top < r.top || t.bottom > r.bottom) out.push(name + ': the words are higher than the link'); if (line < 12) out.push(name + ': ' + line + ' px');
        for (const o of c.querySelectorAll('.comm-card-name, .comm-card-desc, .comm-card-badges, a.comm-author, .comm-unpub-btn, .comm-author, .comm-save-count')) { const q = box(o); if (q.bottom > t.top + 1 && q.top < t.bottom - 1 && q.right > t.left && q.left < t.right) out.push(`${name}: the words touch ${o.className}`); }
        a.scrollIntoView({ block: 'center' }); const n = box(a); for (const [x, y] of [[n.left + 3, n.top + 3], [n.right - 3, n.bottom - 3], [n.left + n.width / 2, n.top + n.height / 2]]) if (!a.contains(document.elementFromPoint(x, y))) out.push(name + ': something lies on the link');
      } return out; });
    assert(!bad.length, `${sport}: ${bad.slice(0, 4).join(' | ')}`);
  }
  await ctx.close();
});

for (const size of ['iPhone', 'computer']) test(`app, ${size}: the link opens the play over the list, the card puts the play on the board`, async () => {
  const { ctx, page } = await open('/app?court=american_football', { size }); await community(page, 'Basketball');
  const play = LIBRARY.find(p => p.id === 'basketball_pick_and_roll'), before = await page.evaluate(() => [state.courtId, JSON.stringify(state.tokenPositions || null), state.objects.length].join()), tap = l => (size === 'iPhone' ? l.tap() : l.click());
  await tap(card(page, play.name).locator('.comm-steps')); await page.waitForFunction(() => document.querySelector('#watch-window.open .ww-stage svg')); assert(ctx.pages().length === 1, 'the link opened a tab');
  await tap(page.locator('.ww-close')); assert(!await page.locator('#watch-window').isVisible(), 'the window stays');
  // The way of a computer to a new tab still leads to the page.
  if (size === 'computer') { const [tab] = await Promise.all([ctx.waitForEvent('page'), card(page, play.name).locator('.comm-steps').click({ modifiers: ['ControlOrMeta'] })]); await tab.waitForLoadState('domcontentloaded'); assert(new URL(tab.url()).pathname === pageOf(play.id) && await tab.evaluate(() => window.opener === null && !sessionStorage.length), tab.url()); await tab.close(); }
  assert(await page.evaluate(() => [state.courtId, JSON.stringify(state.tokenPositions || null), state.objects.length].join()) === before && await card(page, play.name).isVisible() && !await page.evaluate(() => state.readyPlay), 'the link changed the board');
  // A finger on the picture.
  const at = await card(page, play.name).locator('.comm-card-thumb').boundingBox(), x = at.x + at.width / 2, y = at.y + at.height / 2; await (size === 'iPhone' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await page.waitForFunction(n => state.readyPlay?.name === n, play.name);
  assert(ctx.pages().length === 1, 'the card opened a page'); await ctx.close();
});

test('app: by keyboard, card and link are two stops, and each does its own', async () => {
  const { ctx, page } = await open('/app'); await community(page, 'Volleyball');
  const play = LIBRARY.find(p => p.id === 'volleyball_51_rotation'), own = card(page, play.name);
  await own.locator('.comm-card-open').focus(); assert(await own.locator('.comm-card-open').evaluate((e, n) => e.tagName === 'BUTTON' && e.getAttribute('aria-label') === `Load ${n}`, play.name), 'the card has no name');
  await page.keyboard.press('Tab'); assert(await page.evaluate(() => document.activeElement.className) === 'comm-steps', await page.evaluate(() => document.activeElement.outerHTML.slice(0, 200)));
  const [tab] = await Promise.all([ctx.waitForEvent('page'), page.keyboard.press('Enter')]); await tab.waitForLoadState('domcontentloaded');
  assert(new URL(tab.url()).pathname === pageOf(play.id) && !await page.evaluate(() => state.readyPlay), 'Enter on the link'); await tab.close();
  await own.locator('.comm-card-open').focus(); await page.keyboard.press('Space'); await page.waitForFunction(n => state.readyPlay?.name === n, play.name); await ctx.close();
});

test('app: a phone that shows the page in place of the board loses no drawing', async () => {
  const { ctx, page } = await open('/app?court=american_football', { size: 'Android phone' });
  await page.evaluate(() => { state.objects.push({ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[300, 200], [500, 260]] }); redrawAll(); });
  await community(page, 'Basketball');
  await card(page, LIBRARY.find(p => p.id === 'basketball_pick_and_roll').name).locator('.comm-steps').tap(); const link = page.locator('.ww-tips'); await link.evaluate(a => a.removeAttribute('target'));
  await link.tap(); await page.waitForURL(/\/plays\//);
  // Back, and by the way of a coach without a Back button: the installed app starts again.
  await page.goto(BASE + '/app'); await page.waitForFunction(() => document.querySelector('.player-token') && state.objects.length === 1);
  assert(await page.evaluate(() => state.courtId) === 'american_football', 'another court'); await ctx.close();
});

for (const choice of ['no', 'yes']) test(`app: the event names the play, and with the answer "${choice}" ${choice === 'yes' ? 'Google gets it' : 'nobody gets it'}`, async () => {
  const { ctx, page, asked } = await open('/app', { choice }); await community(page, 'Basketball');
  await card(page, LIBRARY.find(p => p.id === 'basketball_pick_and_roll').name).locator('.comm-steps').click();
  assert(await events(page) === 'basketball_pick_and_roll', await events(page));
  assert(asked.some(u => /googletagmanager/.test(u)) === (choice === 'yes'), `${choice}: ${asked}`); await ctx.close();
});

for (const size of ['iPhone', 'Android phone', 'iPad', 'computer']) test(`community page, ${size}: the link on the plays with a page, 44 px, and the cards in line`, async () => {
  const { ctx, page } = await open('/community', { size });
  while (await page.locator('#load-more-btn').isVisible()) await page.locator('#load-more-btn').click();
  const { cards, bad } = await page.evaluate(() => { const box = e => e.getBoundingClientRect(), all = [...document.querySelectorAll('.play-card')], bad = [];
    if (document.documentElement.scrollWidth > innerWidth) bad.push('the page is too wide');
    const cards = all.map(c => { const a = c.querySelectorAll('.play-card-steps'), name = c.querySelector('.play-card-name').textContent, k = box(c), foot = box(c.querySelector('.play-card-footer'));
      for (const d of all) if (Math.abs(box(d).top - k.top) < 1 && (Math.abs(box(d).bottom - k.bottom) > 1 || Math.abs(box(d.querySelector('.play-card-footer')).top - foot.top) > 1)) { bad.push(name + ': not in line'); break; }
      if (a[0]) { const r = box(a[0]); if (r.height < 44 || r.left < k.left || r.right > k.right || r.bottom > foot.top + 1 || r.top < box(c.querySelector('.play-card-name')).bottom - 1) bad.push(`${name}: ${JSON.stringify(r)}`); }
      return { name, by: c.querySelector('.play-card-author').textContent, n: a.length, href: a[0]?.getAttribute('href'), words: a[0]?.querySelector('span').textContent, label: a[0]?.getAttribute('aria-label') || '', title: c.querySelector('.play-card-link').getAttribute('href') }; }); return { cards, bad }; });
  assert(!bad.length, bad.slice(0, 4).join(' | ')); assert(cards.length === LIBRARY.length + PLAYS.length, `${cards.length} cards`);
  for (const c of cards) { const ours = c.by === 'by CourtDraw Team', play = ours && LIBRARY.find(p => p.name === c.name && (pageOf(p.id) || null) === (c.href || null));
    assert(ours ? play : !c.n, `${c.name} ${c.by}: ${c.href}`); if (c.n) assert(c.words === wordsOf(play) && c.label.startsWith(c.words) && c.label.includes(c.name), JSON.stringify(c));
    if (ours) assert(c.title === (pageOf(play.id) || `/play/${play.id}`), `${c.name}: ${c.title}`); }
  assert(cards.filter(c => c.n).length === PLAY_PAGES.length, 'not every page has its link');
  const id = 'basketball_pick_and_roll', link = page.locator(`.play-card-steps[href="${pageOf(id)}"]`); await (SCREENS[size][2] ? link.tap() : link.click()); await page.waitForURL('**' + pageOf(id)); await ctx.close();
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
