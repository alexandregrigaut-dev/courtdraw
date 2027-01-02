// The two free tools beside the board, Match Day (/match-day/) and Match Chart
// (/match-chart, another app): the homepage, the board and the sport pages lead
// to them, the drawing stays, and nothing opens by itself.
//
// Chromium and WebKit, the pages from this folder.
//
// Run: node tests/free-tools.mjs [part of a test name]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { SPORTS } from '../match-day/teams.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, files) => tests.push({ name, fn, files });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
let browser;
const NO = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }) };
async function open(size, { storage = NO, country, js = true, at = '/' } = {}) {
  const phone = Math.min(...size) < 600, ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block', javaScriptEnabled: js });
  await ctx.addInitScript(s => { for (const k in s) localStorage.setItem(k, s[k]); }, storage);
  await ctx.route(u => u.origin !== BASE, r => (country && /geojs/.test(r.request().url()) ? r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ country }) }) : r.abort()));
  const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); page.setDefaultTimeout(8000);
  await page.goto(BASE + at); await page.waitForTimeout(300); return { ctx, page };
}
const PHONE = [390, 844], COMPUTER = [1280, 800];
// Somebody who has been here before, on this court.
const later = (court, more = {}) => ({ ...NO, cd_welcomed: '1', cd_guest_note: '1', courtdraw_free_court: court, courtdraw_visits: JSON.stringify({ n: 3, seen: Date.now() }), cd_return_prompt_shown: '1', ...more });
const board = (court, size = PHONE, more) => open(size, { storage: later(court, more), at: `/app?court=${court}` });
const opened = page => page.evaluate(() => dataLayer.map(a => [...a]).filter(a => a[0] === 'event' && a[1] === 'free_tool_open').map(a => `${a[2].tool} ${a[2].place}`));
// A click that counts, without leaving the page.
const stay = page => page.evaluate(() => addEventListener('click', e => { if (e.target.closest('a[href]')) e.preventDefault(); }));
const card = page => page.evaluate(() => { const c = document.getElementById('mc-card'); return c.classList.contains('show') && c.offsetHeight > 0 ? c.querySelector('strong').textContent : ''; });
const nowOn = (page, court) => page.evaluate(id => { state.courtId = id; setCourtChip(COURTS.find(c => c.id === id)); }, court);

test('homepage: the section stands between the sports and the pricing, with both tools', async () => {
  for (const size of [PHONE, [320, 640], COMPUTER]) {
    const { ctx, page } = await open(size);
    const got = await page.evaluate(() => { const s = document.getElementById('free-tools'), box = e => e.getBoundingClientRect(), cards = [...s.querySelectorAll('.tool')];
      return { before: s.previousElementSibling.id, after: s.nextElementSibling.id, words: s.innerText.replace(/\s+/g, ' '), links: [...s.querySelectorAll('a')].map(a => `${a.textContent.trim()} ${a.getAttribute('href')} ${box(a).height >= 44}`), beside: Math.abs(box(cards[0]).top - box(cards[1]).top) < 2, below: box(cards[1]).top >= box(cards[0]).bottom }; });
    assert(got.before === 'sports' && got.after === 'pricing', `between ${got.before} and ${got.after}`);
    for (const w of ['Two Free Tools for the Match', `Set the line-up, get a fair substitution plan, print or share it. For ${Object.keys(SPORTS).length} team sports.`, 'Chart a tennis match point by point and send the numbers to the coach.', 'Free for everyone. No account.']) assert(got.words.includes(w), `"${w}" is missing: ${got.words}`);
    assert(got.links.join() === 'Open Match Day /match-day/ true,Open Match Chart /match-chart true', got.links.join());
    assert(size === COMPUTER ? got.beside : got.below, `${size}: how the cards stand`); await ctx.close();
  }
});
test('homepage: the pictures are light, have their size and load late', async () => {
  const pics = [...read('index.html').split('id="free-tools"')[1].split('</section>')[0].matchAll(/<img\b[^>]*>/g)].map(m => m[0]);
  assert(pics.length === 4, `${pics.length} pictures`);
  for (const p of pics) {
    const src = /src="([^"]+)"/.exec(p)[1], bytes = fs.statSync(path.join(ROOT, src)).size;
    assert(/loading="lazy"/.test(p) && /width="\d+"/.test(p) && /height="\d+"/.test(p), p); assert(bytes < 25000, `${src}: ${bytes} bytes`);
  }
  const { ctx, page } = await open(PHONE);
  await page.locator('#free-tools .tool').first().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('#free-tools img')].every(i => i.complete && i.naturalWidth > 0)); await ctx.close();
});
test('both tools have their own logo beside their name: homepage, board and the pages of the sports', async () => {
  const logos = (page, where) => page.evaluate(async where => Promise.all([...document.querySelectorAll(where)].map(async e => {
    const i = e.querySelector('img'), range = document.createRange(); i.loading = 'eager'; await i.decode(); range.selectNodeContents(e.lastChild); const a = i.getBoundingClientRect(), b = range.getBoundingClientRect();
    return [e.textContent, i.getAttribute('src'), i.alt, a.width === a.height && a.width >= 28 && a.width <= 48, a.right < b.left && a.top < b.bottom && b.top < a.bottom].join(); })), where);
  const day = 'Match Day,/match-day/app/icons/small-v2.svg,,true,true', chart = 'Match Chart,/assets/tools/match-chart-small.svg,,true,true', is = (got, want, where) => assert(got.join(' | ') === want.join(' | '), `${where}: ${got.join(' | ')}`);
  for (const size of [PHONE, [320, 640], COMPUTER]) { const { ctx, page } = await open(size); is(await logos(page, '#free-tools h3'), [day, chart], `homepage ${size}`); await ctx.close(); }
  for (const size of [PHONE, [320, 640], COMPUTER]) { const { ctx, page } = await board('football_full', size); await page.evaluate(() => openFreeTools()); await page.waitForTimeout(250); is(await logos(page, '.ft-tool strong'), [day, chart], `board ${size}`); await ctx.close(); }
  for (const [slug, want] of [['football', day], ['basketball', day], ['tennis', chart], ['padel', chart], ['pickleball', chart], ['table-tennis', chart], ['beach-tennis', chart]]) {
    const { ctx, page } = await open(PHONE, { at: `/${slug}-tactics-board/` }); await page.evaluate(() => [...document.querySelectorAll('h2')].find(h => h.textContent.startsWith('Also from CourtDraw')).lastChild.id = 'the-tool'); is(await logos(page, '#the-tool'), [want], slug); await ctx.close();
  }
});
test('homepage: the menu and the footer lead to them, on a phone and a computer', async () => {
  for (const size of [PHONE, COMPUTER]) {
    const { ctx, page } = await open(size); if (size === PHONE) await page.click('#nav-hamburger');
    const menu = page.locator(size === PHONE ? '#nav-mobile-menu' : '.nav-links');
    const words = (await menu.locator('a:visible').allTextContents()).map(w => w.trim()); assert(words.slice(0, 4).join() === 'Sports,Plays,Free Tools,Pricing', words.join());
    await menu.getByText('Free Tools').click(); await page.waitForTimeout(700);
    const top = await page.evaluate(() => document.querySelector('#free-tools h2').getBoundingClientRect().top); assert(top > 60 && top < 400, `${size}: the title is at ${Math.round(top)}`);
    assert(size !== PHONE || !await menu.isVisible(), 'the menu stays open'); await ctx.close();
  }
  const column = read('index.html').split('<h3>CourtDraw</h3>')[1].split('</ul>')[0];
  assert(/href="\/match-day\/"[^>]*>Match Day \(free\)<\/a><\/li>\s*<li><a href="\/match-chart"[^>]*>Match Chart \(free\)/.test(column), 'the footer');
});
test('homepage: a coach who is signed in finds them too', async () => {
  const FILES = { 'firebase-app.js': 'export const initializeApp = () => ({});', 'firebase-firestore.js': 'export const getFirestore = () => ({}); export const doc = () => ({}); export const getDoc = async () => ({ exists: () => true, data: () => ({ plan: "pro", subscriptionStatus: "active" }) });' };
  FILES['firebase-auth.js'] = 'export const getAuth = () => ({ authStateReady: async () => {} }); export const onAuthStateChanged = (a, f) => setTimeout(() => f({ uid: "u1", email: "coach@example.com" }), 0); export const signOut = async () => {}, initializeAuth = getAuth, indexedDBLocalPersistence = {}, browserLocalPersistence = {}, browserSessionPersistence = {};';
  const { ctx, page } = await open(PHONE); await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: FILES[r.request().url().split('/').pop()] || '' }));
  await page.reload(); await page.waitForFunction(() => getComputedStyle(document.getElementById('acct-section')).display !== 'none');
  assert(!await page.locator('#pricing').isVisible() && await page.locator('#free-tools').isVisible(), 'the section is gone'); await ctx.close();
});
test('homepage: one line in the free plan, and no price has changed', () => {
  const plans = read('index.html').split('<div class="plans">')[1].split('<p class="middle">')[0].split('<h3 class="plan-name">').slice(1);
  assert(plans[0].includes('<li>Match Day and Match Chart</li>'), 'Free'); assert(!/Match (Day|Chart)/.test(plans[1] + plans[2]), 'Pro or Club');
  assert(plans[0].includes('€0') && plans[1].includes('€6') && plans[2].includes('€99'), 'a price');
}, true);

test('board: "Free tools" opens the two cards, the one for this court on top', async () => {
  for (const [court, first, day] of [['football_full', 'Match Day', '/match-day/?sport=football'], ['basketball_half', 'Match Day', '/match-day/?sport=basketball'], ['tennis_singles', 'Match Chart', '/match-day/'], ['padel', 'Match Chart', '/match-day/'], ['squash', 'Match Chart', '/match-day/'], ['volleyball', 'Match Day', '/match-day/?sport=volleyball'], ['ice_hockey', 'Match Day', '/match-day/?sport=ice_hockey'], ['korfball', 'Match Day', '/match-day/']]) {
    const { ctx, page } = await board(court, court === 'football_full' ? COMPUTER : PHONE);
    assert(!await page.locator('#modal-free-tools').isVisible(), 'it opened by itself');
    await page.evaluate(() => { if (!document.getElementById('toolbar').classList.contains('tb-expanded')) toggleToolbarExpanded(); }); const button = page.locator('#btn-free-tools'); assert(await button.isVisible(), `${court}: no button`);
    assert(await button.evaluate(b => b.nextElementSibling.textContent.includes('Follow us') && b.innerText.trim().endsWith('Free tools')), 'beside Follow us');
    await button.evaluate(b => b.click()); await page.waitForTimeout(250);
    const got = await page.evaluate(() => { const w = document.getElementById('modal-free-tools'), top = e => e.getBoundingClientRect().top; return { names: [...w.querySelectorAll('.ft-tool')].sort((a, b) => top(a) - top(b)).map(c => c.querySelector('strong').textContent), order: [...w.querySelectorAll('.ft-tool strong')].map(e => e.textContent), links: Object.fromEntries([...w.querySelectorAll('.ft-tool a')].map(a => [a.textContent.trim(), [a.getAttribute('href'), a.target, a.rel, a.offsetHeight >= 44].join()])), focus: w.contains(document.activeElement), wide: w.scrollWidth <= innerWidth }; });
    const words = await page.textContent('#ft-match-day p'); assert(words === `Set the line-up, get a fair substitution plan, print or share it. For ${Object.keys(SPORTS).length} team sports.`, words);
    assert(got.names[0] === first && got.order.join() === got.names.join(), `${court}: ${got.names} (read as ${got.order})`); assert(got.focus && got.wide, 'focus or width');
    assert(got.links['Open Match Day'] === `${day},_blank,noopener,true`, JSON.stringify(got.links)); assert(got.links['Open Match Chart'] === '/match-chart,_blank,noopener noreferrer,true', JSON.stringify(got.links));
    await page.keyboard.press('Escape'); await page.waitForTimeout(100); assert(!await page.locator('#modal-free-tools').isVisible(), 'Escape'); assert(!page.errors.length, page.errors.join()); await ctx.close();
  }
});
test('board: a tool opens beside the drawing, which stays', async () => {
  const { ctx, page } = await board('football_full'); await page.evaluate(() => { state.tokenPositions[0].pct[0] += 0.05; openFreeTools(); });
  const before = await page.evaluate(() => JSON.stringify(state.tokenPositions)), [other] = await Promise.all([ctx.waitForEvent('page'), page.locator('#modal-free-tools a').first().click()]);
  await other.waitForLoadState('domcontentloaded'); assert(new URL(other.url()).pathname === '/match-day/', other.url());
  assert(new URL(page.url()).pathname === '/app' && before === await page.evaluate(() => JSON.stringify(state.tokenPositions)), 'the board'); await ctx.close();
});
const SPORTS_COURT = Object.fromEntries(Object.entries(SPORTS).map(([sport, { court }]) => [court, sport]));
// Every court on which a sport of Match Day is played. A new sport there needs its card here.
const PLAYED = Object.entries(SPORTS).flatMap(([sport, { court }]) => (/_(full|half)$/.test(court) ? ['full', 'half'].map(part => [court.replace(/_(full|half)$/, `_${part}`), sport]) : [[court, sport]]));
test('board: every sport of Match Day has its card on a later visit, and no other sport has', async () => {
  const one = await board('whiteboard'); const got = await one.page.evaluate(() => COURTS.filter(c => cardFor(c.id) === 'match_day').map(c => [c.id, matchDayAddress(c.id)])); await one.ctx.close();
  const list = all => all.map(a => a.join(' ')).sort().join(', ');
  assert(PLAYED.length === Object.keys(SPORTS).length + 2 && list(got) === list(PLAYED.map(([court, sport]) => [court, `/match-day/?sport=${sport}`])), list(got));
  await Promise.all([...PLAYED.map(([court, sport]) => [court, 'Match Day', sport]), ['tennis_singles', 'Match Chart'], ['futsal_mini', ''], ['roller_hockey', ''], ['rugby_league', ''], ['beach_volleyball', ''], ['badminton_singles', ''], ['whiteboard', '']].map(async ([court, want, sport]) => {
    const { ctx, page } = await board(court); assert(await card(page) === want, `${court}: "${await card(page)}"`);
    if (want) { const a = await page.evaluate(() => { const l = document.getElementById('mc-link'); return [l.getAttribute('href'), l.target, l.rel].join(); }); assert(a === (sport ? `/match-day/?sport=${sport},_blank,noopener` : '/match-chart,_blank,noopener noreferrer'), a); }
    await ctx.close();
  }));
  const first = await open(PHONE, { at: '/app?court=football_full' }); assert(await card(first.page) === '', 'on the first visit'); await first.ctx.close();
});
test('board: the card opens Match Day with the sport of this court', async () => {
  await Promise.all(['volleyball', 'ice_hockey', 'field_hockey', 'rugby_union', 'netball', 'futsal', 'handball', 'lacrosse', 'water_polo', 'floorball'].map(async court => {
    const { ctx, page } = await board(court), [other] = await Promise.all([ctx.waitForEvent('page'), page.click('#mc-link')]); await other.waitForFunction(() => document.querySelector('#names') && !location.search);
    const seen = await other.$eval('[name="sport"]:checked', e => e.value); assert(seen === SPORTS_COURT[court], `${court}: ${seen}`); await ctx.close();
  }));
});
test('board: closing the card of one tool is for good, and leaves the other', async () => {
  const { ctx, page } = await board('football_full'); await page.click('#mc-card .mc-x'); assert(await card(page) === '', 'X');
  await page.reload(); await page.waitForTimeout(400); assert(await card(page) === '', 'it came back');
  await nowOn(page, 'basketball_half'); assert(await card(page) === '', 'on the other sport'); await nowOn(page, 'padel'); assert(await card(page) === 'Match Chart', 'Match Chart went too'); await ctx.close();
  const old = await board('football_full', PHONE, { courtdraw_matchchart_dismissed: '1' }); assert(await card(old.page) === 'Match Day', 'closed with Match Chart'); await nowOn(old.page, 'tennis_singles'); assert(await card(old.page) === '', 'Match Chart came back'); await old.ctx.close();
});
test('board: the Match Day card comes on three later visits at most, the Match Chart card as before', async () => {
  for (const [court, want] of [['football_full', 'Match Day,Match Day,Match Day,,'], ['tennis_singles', 'Match Chart,Match Chart,Match Chart,Match Chart,Match Chart']]) {
    const { courtdraw_visits, ...storage } = later(court), { ctx, page } = await open(PHONE, { storage, at: `/app?court=${court}` }), seen = [];
    await ctx.addInitScript(() => { if (!localStorage.getItem('next_visit')) return; localStorage.removeItem('next_visit'); const v = JSON.parse(localStorage.getItem('courtdraw_visits')); v.seen = 0; localStorage.setItem('courtdraw_visits', JSON.stringify(v)); });
    for (let i = 0; i < 5; i++) {
      if (i) { await page.evaluate(() => localStorage.setItem('next_visit', '1')); await page.reload(); await page.waitForTimeout(300); }
      seen.push(await card(page)); await page.reload(); await page.waitForTimeout(300);
      assert(await card(page) === seen[i], `${court}, visit ${i + 1}: another card after a reload`);
    }
    assert(seen.join() === want, `${court}: ${seen.join()}`); await ctx.close();
  }
});
test('board: the card gives way to every other message and stays away', async () => {
  for (const court of ['football_full', 'padel']) for (const [id, on] of [['return-visitor-banner', 'visible'], ['pwa-banner', 'visible'], ['export-share-banner', 'show'], ['trial-banner', 'show']]) {
    const { ctx, page } = await board(court); assert(await card(page), 'no card to begin with');
    await page.evaluate(([id, on]) => document.getElementById(id).classList.add(on), [id, on]); await page.waitForTimeout(150); assert(await card(page) === '', `${court}: with ${id}`);
    assert(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--mc-h')) === '0px', 'its strip stays');
    await nowOn(page, court); assert(await card(page) === '', `${id}: after another court`);
    await page.evaluate(([id, on]) => document.getElementById(id).classList.remove(on), [id, on]); await page.waitForTimeout(150); assert(await card(page) === '', `${id}: it comes back and moves the board`); await ctx.close();
  }
});

test('board: a line-up from Match Day is no ready-made play: no word about Pro, and it is not counted', async () => {
  const { ctx, page } = await open(PHONE, { storage: { ...later('football_full'), courtdraw_matchday_dismissed: '1' }, at: '/match-day/' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('courtdraw_plays_opened')) localStorage.setItem('courtdraw_plays_opened', '5'); addEventListener('DOMContentLoaded', () => { window.said = []; const f = window.showToast; if (f) window.showToast = (...a) => { said.push(a[0]); return f(...a); }; }); });
  const now = () => page.evaluate(() => [localStorage.getItem('courtdraw_plays_opened'), said.filter(t => /Great taste/.test(t)).length, state.courtId, state.tokenPositions.filter(t => t.label === 'GK').length].join());
  await page.fill('#names', ['Leo', 'Mia', 'Sam', 'Emma', 'Noah', 'Lily', 'Max', 'Zoe', 'Finn'].join('\n'));
  await page.locator('#to-board').evaluate(b => b.click()); await page.waitForURL('**/app**'); await page.waitForTimeout(1800);
  assert(await now() === '5,0,football_full,1', `the line-up: ${await now()}`);
  // A play with an id is a ready-made one, as before.
  await page.evaluate(() => sessionStorage.setItem('courtdraw_queued_play', JSON.stringify({ id: 'x', name: 'Wall pass', courtId: 'football_full', tokens: [{ team: 'blue', label: 'GK', pct: [.1, .5] }], objects: [], phases: [], currentPhase: 0, authorName: 'Ana', _source: 'published' })));
  await page.goto(`${BASE}/app?loadplay=1`); await page.waitForTimeout(1800);
  assert(await now() === '6,1,football_full,1', `a ready-made play: ${await now()}`); await ctx.close();
});
test('sport pages: football and basketball lead to Match Day, the racket pages to /match-chart', async () => {
  for (const [slug, name, href, rel] of [['football', 'Match Day', '/match-day/football/', 'noopener'], ['basketball', 'Match Day', '/match-day/basketball/', 'noopener'], ...['tennis', 'padel', 'pickleball', 'table-tennis', 'beach-tennis'].map(s => [s, 'Match Chart', '/match-chart', 'noopener noreferrer'])]) {
    const { ctx, page } = await open(PHONE, { at: `/${slug}-tactics-board/` }); assert(await page.getByRole('heading', { name: `Also from CourtDraw: ${name}` }).count() === 1, `${slug}: no block`);
    const link = page.getByRole('link', { name: `Open ${name} →` }); assert(await link.evaluate(a => [a.getAttribute('href'), a.target, a.rel].join()) === `${href},_blank,${rel}`, slug); assert(!read(`${slug}-tactics-board/index.html`).includes('match-chart.vercel.app'), `${slug}: the long address`);
    await stay(page); await link.click(); assert((await opened(page)).join() === `${name.toLowerCase().replace(' ', '_')} sport_page`, `${slug}: ${await opened(page)}`); await ctx.close();
  }
});
test('opening a tool is one event, with the place', async () => {
  const home = await open(COMPUTER); await stay(home.page); for (const a of ['#free-tools a >> nth=0', '#free-tools a >> nth=1', 'footer >> text=Match Day (free)', 'footer >> text=Match Chart (free)']) await home.page.click(a);
  assert((await opened(home.page)).join() === 'match_day homepage,match_chart homepage,match_day homepage_footer,match_chart homepage_footer', (await opened(home.page)).join()); await home.ctx.close();
  const { ctx, page } = await board('football_full', COMPUTER); await stay(page); await page.click('#mc-link'); await page.evaluate(() => openFreeTools()); await page.locator('#modal-free-tools a').nth(0).click(); await page.locator('#modal-free-tools a').nth(1).click();
  assert((await opened(page)).join() === 'match_day board_card,match_day board,match_chart board', (await opened(page)).join());
  await nowOn(page, 'padel'); await page.evaluate(() => { closeModal('modal-free-tools'); }); await page.click('#mc-link'); assert((await opened(page)).at(-1) === 'match_chart board_card', (await opened(page)).join()); await ctx.close();
});
test('after "Refuse" nothing is sent, wherever a tool is opened', async () => {
  for (const at of ['/', '/football-tactics-board/', '/app?court=football_full']) {
    const { ctx, page } = await open(COMPUTER, { storage: later('football_full'), at }); const sent = []; page.on('request', r => { if (/google|facebook/.test(new URL(r.url()).host) && !/fonts/.test(r.url())) sent.push(r.url()); });
    await stay(page); await page.locator('a[href^="/match-day/"]').first().click(); await page.waitForTimeout(300); assert(!sent.length, `${at}: ${sent}`); await ctx.close();
  }
});
test('the privacy page says what happens to the names in Match Day', () => {
  const [, after] = read('privacy.html').split(/<li><strong>Shared boards and training sessions<\/strong>.*?<\/li>\s*/);
  assert(after.startsWith('<li><strong>Match Day</strong>: the names or numbers you type, the line-up, the plan and the minutes of matches you keep stay in your browser. We do not receive them. If you share a sheet by link, it is contained in the link itself, and anyone who has the link can see it. The link shows names only if you choose that.</li>'), after.slice(0, 200));
});
test('/match-day goes to /match-day/, as the other pages do', () => {
  assert(/\[\[redirects\]\]\s*from = "\/match-day"\s*to\s*= "\/match-day\/"\s*status = 301/.test(read('netlify.toml')), 'no rule');
}, true);

let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const engine of ['chromium', 'webkit']) {
  try { browser = await pw[engine].launch(); }
  catch (e) {
    // Never silent: a skipped engine must not look like a passing one. In CI
    // it is a failure, because the workflow installs both.
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${wanted.length} tests did NOT run`);
    continue;
  }
  const queue = wanted.filter(t => !t.files || engine === 'chromium');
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
