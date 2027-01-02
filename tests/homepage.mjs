// The homepage: a real board on the first screen, short on a phone, every link
// that has to be there, and one way to the board without a welcome window.
//
// Chromium and WebKit, the pages from this folder.
//
// Run: node tests/homepage.mjs [part of a test name]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

test('a phone shows a real board under the button on the first screen, with the cookie question too', async () => {
  for (const storage of [NO, {}]) for (const size of [PHONE, [360, 740]]) {
    const { ctx, page } = await open(size, { storage });
    const got = await page.evaluate(() => { const box = e => e.getBoundingClientRect(), b = box(document.querySelector('.hero .btn-primary')), pics = [...document.querySelectorAll('.hero svg.board')].map(box).filter(r => r.width), p = pics[0]; return { count: pics.length, under: p && p.top - b.bottom, seen: p && (Math.min(innerHeight, p.bottom) - p.top) / p.height, tall: p && p.height > p.width * .9, button: b.bottom < innerHeight, asked: !!document.getElementById('pc-bar') }; });
    assert(got.asked === (storage !== NO), 'the cookie question'); assert(got.count === 1 && got.tall && got.button && got.under >= 0 && got.under < 60, `${size}: ${JSON.stringify(got)}`);
    assert(got.seen >= (size === PHONE ? .5 : .3), `${size}${storage === NO ? '' : ' with the question'}: ${Math.round(got.seen * 100)} % of the board`); await ctx.close();
  }
});
test('at most nine screens long on a phone, and no wider than the screen anywhere', async () => {
  for (const size of [PHONE, [320, 640], [768, 1024], COMPUTER]) { const { ctx, page } = await open(size); const [long, wide] = await page.evaluate(() => [document.documentElement.scrollHeight / innerHeight, document.documentElement.scrollWidth - innerWidth]);
    assert(wide <= 0, `${size}: ${wide} px too wide`); if (size === PHONE) assert(long <= 9, `${long.toFixed(1)} screens`); assert(!page.errors.length, page.errors.join()); await ctx.close(); }
});
test('a computer shows a laptop, a tablet and a phone, each with its play', async () => {
  const { ctx, page } = await open(COMPUTER); const got = await page.evaluate(() => [...document.querySelectorAll('.hero svg.board')].filter(s => s.getBoundingClientRect().width).map(s => { const r = s.getBoundingClientRect(); return [s.closest('[data-device]').dataset.device, r.bottom <= innerHeight, r.width > r.height]; }));
  assert(JSON.stringify(got.sort()) === JSON.stringify([['laptop', true, true], ['phone', true, false], ['tablet', true, true]]), JSON.stringify(got));
  assert(await page.getByRole('img', { name: 'Three plays drawn in CourtDraw: a basketball pick and roll, a football overlap and a volleyball attack.' }).count() === 1, 'the description'); await ctx.close();
});
test('the button opens the list of courts at once, without a welcome window', async () => {
  for (const size of [PHONE, COMPUTER]) { const { ctx, page } = await open(size); await page.click('.hero .btn-primary'); await page.waitForFunction(() => document.getElementById('modal-court-picker')?.classList.contains('open'));
    await page.waitForTimeout(900); assert(await page.evaluate(() => [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id).join()) === 'modal-court-picker', 'something else is open');
    await page.goto(BASE + '/app?courts=1'); await page.evaluate(() => { localStorage.setItem('courtdraw_free_court', 'padel'); }); await page.reload(); await page.waitForTimeout(900); assert(!await page.evaluate(() => document.querySelector('.modal-backdrop.open')), 'a coach who has a court gets the list again'); await ctx.close(); }
});
test('every sport button opens its own court', async () => {
  const WANT = { Basketball: 'basketball_half', 'Football / Soccer': 'football_full', Volleyball: 'volleyball', Futsal: 'futsal', 'American Football': 'american_football', Tennis: 'tennis_singles', Padel: 'padel' };
  const { ctx, page } = await open(PHONE), got = await page.evaluate(() => [...document.querySelectorAll('.pick a')].map(a => [a.textContent.trim(), a.getAttribute('href'), a.getBoundingClientRect().height, a.getBoundingClientRect().top]));
  assert(JSON.stringify(got.map(g => [g[0], g[1]])) === JSON.stringify([...Object.entries(WANT).map(([n, c]) => [n, `/app?court=${c}`]), ['All 34 sports', '#sports']]), JSON.stringify(got)); assert(got.every(g => g[2] >= 40 && g[3] === got[0][3]), 'one row, high enough to tap');
  await page.goto(BASE + '/app?court=futsal'); await page.waitForTimeout(900); assert(await page.evaluate(() => state.courtId === 'futsal' && !document.querySelector('.modal-backdrop.open')), 'the court'); await ctx.close();
});
test('every sport page and every part of the site is a normal link', () => {
  const html = read('index.html'), href = new Set([...html.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map(m => m[1])), pages = fs.readdirSync(ROOT).filter(d => d.endsWith('-tactics-board'));
  const missing = [...pages.map(p => `/${p}/`), '/sports/', '/guides/', '/community', '/compare/', '/clubs/', '#faq', '#pricing', '/privacy.html', '/terms.html', '/withdraw'].filter(h => !href.has(h)); assert(pages.length > 30 && !missing.length, `missing: ${missing}`);
  assert((html.match(/class="sport"/g) || []).length === 34, 'sports'); for (const [, src] of html.matchAll(/<img[^>]*src="([^"]*)"/g)) assert(fs.existsSync(path.join(ROOT, src)), `no picture ${src}`); assert(![...html.matchAll(/<img\b[^>]*>/g)].some(m => !/width="\d+" height="\d+"/.test(m[0]) || !/loading="lazy"/.test(m[0])), 'a picture without a size');
}, true);
test('twelve sports are open, the others fold out, also without JavaScript', async () => {
  for (const js of [true, false]) { const { ctx, page } = await open(PHONE, { js }); const n = () => page.locator('.sport:visible').count(); assert(await n() === 12, `${await n()} at first`); await page.click('#sports summary'); assert(await n() === 34, `${await n()} after a tap`);
    assert(!await page.locator('.faq details[open]').count(), 'answers are folded'); await page.locator('.faq summary').first().click(); assert(await page.locator('.faq details[open] p').first().isVisible(), 'the answer'); await ctx.close(); }
});
test('the page can be read without JavaScript', async () => {
  const { ctx, page } = await open(PHONE, { js: false }); for (const s of ['h1', '#sports h2', '#how h2', '#plays h2', '#pricing h2', '#clubs h2', '#faq h2', '.last h2']) { await page.locator(s).first().scrollIntoViewIfNeeded(); assert(await page.locator(s).first().isVisible() && await page.locator(s).first().evaluate(e => { let o = 1; for (let p = e; p; p = p.parentElement) o *= +getComputedStyle(p).opacity; return o; }) === 1, s); } await ctx.close();
});
test('prices: euro as they are, other currencies as about, and each button to its plan', async () => {
  const { ctx, page } = await open(COMPUTER); const words = () => page.evaluate(() => document.querySelector('#pricing').innerText.replace(/\s+/g, ' '));
  let w = await words(); for (const s of ['Pro: 7 days free, then €6 a month or €49 a year.', 'Club: 7 days free, then €99 a year.', 'The free plan needs no card. A Pro or Club trial starts with a card. Cancel anytime.', '€6 / month', '€99 / year']) assert(w.includes(s), `missing: ${s}`); assert(!/about/.test(w), 'about, in euro');
  const to = () => page.evaluate(() => [...document.querySelectorAll('#pricing a.btn')].map(a => a.getAttribute('href')).join(' ')); assert(await to() === '/app?courts=1 login.html?checkout=proMonthly login.html?checkout=club', await to());
  await page.click('#toggle-annual'); assert(await to() === '/app?courts=1 login.html?checkout=proYearly login.html?checkout=club' && (await words()).includes('€49 / year'), await to()); await ctx.close();
  const uk = await open(COMPUTER, { country: 'GB' }); await uk.page.waitForTimeout(400); w = await uk.page.evaluate(() => document.querySelector('#pricing').innerText.replace(/\s+/g, ' ')); assert(w.includes('Pro: 7 days free, then about £5 a month or about £45 a year.') && w.includes('about £85 a year') && w.includes('about £5 / month') && !/€[1-9]/.test(w), w.slice(0, 600)); await uk.ctx.close();
});
test('a coach who is signed in sees the membership and the board, on a phone too', async () => {
  const FILES = { 'firebase-app.js': 'export const initializeApp = () => ({});', 'firebase-auth.js': 'export const getAuth = () => ({ authStateReady: async () => {} }); export const onAuthStateChanged = (a, f) => setTimeout(() => f({ uid: "u1", email: "coach@example.com", getIdToken: async () => "t" }), 20); export const signOut = async () => {};',
    'firebase-firestore.js': 'export const getFirestore = () => ({}); export const doc = () => ({}); export const getDoc = async () => ({ exists: () => true, data: () => ({ plan: "pro", subscriptionStatus: "active" }) });' };
  for (const size of [PHONE, COMPUTER]) { const { ctx, page } = await open(size); await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: FILES[r.request().url().split('/').pop()] })); await page.reload(); await page.locator('#acct-section').waitFor();
    assert(await page.locator('#start-drawing-section').isVisible() && await page.getByText('Manage billing').first().isVisible() && !await page.locator('.hero').isVisible(), 'the parts'); const w = await page.locator('#acct-plan-features').evaluate(e => e.getBoundingClientRect().width); assert(w >= 200, `${size}: the list is ${Math.round(w)} px wide`); assert(!page.errors.length, page.errors.join()); await ctx.close(); }
});
test('nothing jumps while the page loads', async () => {
  for (const size of [PHONE, COMPUTER]) { const { ctx, page } = await open(size, { at: '/robots.txt' }); await page.goto(BASE + '/'); const jump = await page.evaluate(async () => { let sum = 0; if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return 0; new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) sum += e.value; })).observe({ type: 'layout-shift', buffered: true }); for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 60)); } await new Promise(r => setTimeout(r, 300)); return sum; }); assert(jump < .02, `${size}: ${jump.toFixed(3)}`); await ctx.close(); }
});
test('the words of the page: title, headings, and none of the old promises', () => {
  const html = read('index.html'), text = html.replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert(html.includes('<title>CourtDraw | Free Online Tactics Board for Every Coach</title>'), 'title'); assert((html.match(/<h1/g) || []).length === 1 && text.includes('Draw the Play. Send It to Your Team.'), 'h1');
  for (const w of ['tactics board', 'coaching board', 'drawing board', 'online']) assert(text.toLowerCase().includes(w), w);
  for (const w of [/38\+|38 sports/i, /old way/i, /courtdraw way/i, /30 seconds/i, /60 seconds/i, /see how it works/i, /<video/i, /✗/]) assert(!w.test(html), String(w)); assert(html.length < 110000, `${html.length} characters`);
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
      try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
