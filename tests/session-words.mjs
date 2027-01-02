// What we say about the training sessions is what the app does: the window for coaches
// without Pro, the homepage and the guide. And the quiet "New" for who has Pro.
//
// Chromium and WebKit, the pages from this folder, Firebase replaced by a stub.
//
// Run: node tests/session-words.mjs [part of a test name]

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
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);

let browser;
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1180], computer: [1440, 900], 'phone on its side': [750, 343], Duo: [951, 586] };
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
const GUIDE = 'guides/how-to-build-a-training-session-plan/index.html', MOST = +read('src/sessions.js').match(/MOST = (\d+)/)[1];
const plain = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

test('no page and no window still speaks of the first version', () => {
  const files = (dir = '.') => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(f => (/^(node_modules|tests|netlify|match-day|\.)/.test(f.name) ? [] : f.isDirectory() ? files(path.join(dir, f.name)) : /\.(html|txt|py)$/.test(f.name) ? [path.join(dir, f.name)] : []));
  const old = /Session Builder|\bchain(s|ing)?\b[^.\n]{0,40}(plays?|sessions?|tactics)\b|\b3\s*(–|-|to)\s*8\b[^.\n]{0,12}plays|turn (individual )?saved tactics into/gi, out = [];
  for (const f of files()) for (const m of read(f).replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '').matchAll(old)) out.push(`${f}: ${m[0]}`);
  same(out, [], 'found');
});
// The button says Training. "Training session" and "session plan" stay, people look for them; so do the everyday words of the other guides.
test('where the website, the e-mails and the app mean our Training, they do not say "session"', () => {
  const bare = s => [...s.replace(/training[ -]sessions?|session plan(ning|s)?/gi, '').matchAll(/.{0,40}\bsessions?\b.{0,20}/gi)].map(m => m[0].trim()), words = html => html.replace(/<style[\s\S]*?<\/style>|<script(?! type="application\/ld)[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
  for (const f of [GUIDE, 'index.html', 'pe-teachers/index.html', 'what-would-you-play/index.html', 'clubs/index.html', 'compare/index.html', ...['football', 'basketball', 'futsal', 'volleyball', 'tennis'].map(s => `${s}-tactics-board/index.html`)]) same(bare(words(read(f))), [], f);
  assert(/3 plays, 1 training</.test(read('guides/best-tactics-board-apps/index.html')), 'the table of boards');
  // A printed play carries the club's name and logo, a printed training does not.
  assert(/The plays you print go out with your club's logo/.test(read('clubs/index.html')) && !/(training|session)[^.<]*logo/i.test(words(read('clubs/index.html'))), 'the page for clubs');
  same(bare(read('guides/index.html').match(/<p>Ready-made plays, your own plays.*?<\/p>/)[0]), [], 'the list of guides'); same(bare(read('llms.txt').match(/^.*how-to-build-a-training-session-plan\/.*$/m)[0].replace(/\(http.*?\)/, '')), [], 'llms.txt');
  same([...read('netlify/functions/send-email.js').matchAll(/^(?!\s*(?:\/\/|\*)).*$/gm)].flatMap(m => bare(m[0].replace(/\?sessions=1/, ''))), [], 'the e-mails');
  same([...read('courtdraw-app.html').matchAll(/>([^<>{}]*\bsessions?\b[^<>{}]*)</gi)].map(m => m[1].trim()).filter(s => !/[;=]/.test(s)), [], 'the app');
});
test('the guide says the same to people and to Google, and what the app does', () => {
  const html = read(GUIDE), data = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])['@graph']).find(g => g['@type'] === 'FAQPage').mainEntity.map(q => [q.name, q.acceptedAnswer.text]);
  const seen = [...html.matchAll(/<div class="faq-item">\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => [plain(m[1]), plain(m[2])]);
  same(seen, data, 'the questions'); same(data.length, 4, 'how many');
  const say = Object.fromEntries(data); assert(say['How many drills can I put in one training session?'].includes(`${MOST} blocks`), 'the number of blocks'); assert(/^No\./.test(say['Do I need to save each drill separately before building a training session?']), 'saving first'); assert(/link/.test(say['Can I hand the session plan to someone else to run?']) && /PDF/.test(say['Can I hand the session plan to someone else to run?']), 'handing it on'); assert(/^Yes, one\./.test(say['Are training sessions part of the free plan?']), 'the plan');
  for (const [m, name, most] of [[html.match(/<title>(.*?)<\/title>/), 'title', 60], [html.match(/<meta name="description" content="(.*?)"/), 'description', 155]]) assert(m && plain(m[1]).length < most, `${name}: ${m && m[1].length}`);
  assert(html.includes('rel="canonical" href="https://courtdraw.app/guides/how-to-build-a-training-session-plan/"'), 'the address');
  // The print of a session carries no name or logo of a club.
  assert(!/brand|logo/i.test(plain(html.slice(html.indexOf('<main>'), html.indexOf('</main>')))), 'a logo that is not there');
});
test('the maker of the guide has the same words as the page', () => {
  const html = plain(read(GUIDE)), py = read('scripts/generate-guides.py'), at = py.indexOf('"slug": "how-to-build-a-training-session-plan"'), part = py.slice(at, py.indexOf('"slug":', at + 10));
  const lines = [...part.matchAll(/<(?:p|h2)>([\s\S]*?)<\/(?:p|h2)>/g)].map(m => plain(m[1])).filter(Boolean); assert(lines.length > 8, 'its text'); same(lines.filter(l => !html.includes(l)), [], 'not on the page');
});
test('the homepage: card and lists say plan it and start it on court', async () => {
  for (const size of ['iPhone', 'computer']) { const { ctx, page } = await open(size, '/'); await page.locator('#can').scrollIntoViewIfNeeded();
    const c = page.locator('#can .thing', { hasText: 'Training' }); assert(/warm-up/i.test(await c.locator('p').textContent()) && /on court/i.test(await c.locator('p').textContent()), 'the card'); assert(await c.locator('img').evaluate(async i => { i.loading = 'eager'; await i.decode(); return i.naturalWidth === 540 && i.naturalHeight === 360; }), 'the picture');
    same(await page.locator('#pricing .plan.pro li', { hasText: /training/i }).allTextContents(), ['Unlimited training sessions'], 'the list'); same(await page.locator('#pricing .plan', { hasText: 'Start Drawing Free' }).locator('li', { hasText: /training/i }).allTextContents(), ['1 training session'], 'the free list'); same(await c.locator('.mark').textContent(), 'Free', 'the mark'); await ctx.close(); }
  assert(/'Unlimited training sessions — plan them, then start them on court'/.test(read('index.html')), 'the list of who has Pro');
});

const view = page => page.evaluate(() => { const m = document.getElementById('modal-paywall'), t = q => m.querySelector(q)?.textContent.trim() || '', s = m.querySelector('.pw-back svg'); return { open: m.classList.contains('open'), at: s && JSON.stringify([...s.querySelectorAll('[data-t]')].map(x => x.getAttribute('transform'))), no: t('.fp-no'), clock: t('.fp-clock'), name: t('.fp-name'), next: t('.fp-next') }; });
const until = async (page, ok, what) => { for (let k = 0; k < 90; k++) { if (ok(await view(page))) return; await page.waitForTimeout(100); } throw new Error(`${what}: ${JSON.stringify(await view(page)).slice(0, 300)}`); };
const ask = async page => { await page.evaluate(() => showFeaturePreview('session')); await page.waitForFunction(() => document.querySelector('.pw-back svg') && document.querySelector('.fp-clock')); };
test('the one window before a second training shows one on court: the play moves and the minutes run', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await ask(page); const a = await view(page);
  assert(a.open && /^\d of \d$/.test(a.no) && /^(10:00|9:5\d)$/.test(a.clock) && a.name && /^Next: /.test(a.next), JSON.stringify(a));
  same([await page.evaluate(() => [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id)), await page.textContent('#paywall-hero-title'), (await page.textContent('#modal-paywall .pw-cta-text')).trim()], [['modal-paywall'], 'Plan the Whole Season', 'Try Pro 7 Days Free →'], 'one window'); same((await page.textContent('#paywall-reason')).replace(/\s/g, ' '), 'You have your free training. With Pro you plan the whole season. €0 today. Your free training stays, with or without Pro.', 'what it says');
  await until(page, v => v.at !== a.at, 'the play stands still'); await until(page, v => v.clock !== a.clock, 'the clock stands still');
  same((await events(page, 'paywall_shown')).map(e => e.source), ['feature:session'], 'the source'); assert(/Unlimited trainings/.test(await page.textContent('#modal-paywall [data-feature="session"] .pw-feat')), 'its row');
  await page.evaluate(() => { closeModal('modal-paywall'); }); same(await page.locator('.pw-back svg, .fp-clock').count(), 0, 'it runs on'); await page.evaluate(() => openPaywall('', 'header')); await page.waitForTimeout(300); same([(await page.textContent('#modal-paywall .pw-cta-text')).trim(), await page.locator('.fp-run').count()], ['Start 7-Day Free Trial →', 0], 'the next window'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
for (const theme of ['dark', 'light']) test(`the small training is whole on every screen, ${theme}`, async () => {
  for (const size of Object.keys(SCREENS)) { const { ctx, page } = await open(size, '/app?court=basketball_half', { theme }); await ask(page); await page.waitForTimeout(300);
    const low = await page.evaluate(() => innerHeight <= 500); if (low) { assert(!await page.locator('.pw-back').isVisible(), `${size}: it takes the place of the plans`); await ctx.close(); continue; }
    const bad = await page.evaluate(() => { const out = [], m = document.getElementById('modal-paywall'), box = e => e.getBoundingClientRect(), P = box(m.querySelector('.pw-back'));
      for (const q of ['.pw-back svg', '.fp-run', '.fp-no', '.fp-clock', '.fp-name', '.fp-next', '#paywall-hero-title', '#paywall-reason']) { const e = m.querySelector(q), b = box(e); if (!b.width || b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) out.push(`${q} ${JSON.stringify(b)}`); if (e.closest('.pw-back') && (b.bottom > P.bottom + 1 || b.right > P.right + 1)) out.push(`${q} is cut`); }
      const s = box(m.querySelector('.pw-back svg')), r = box(m.querySelector('.fp-run')); if (s.bottom > r.top + 1 && s.right > r.left + 1) out.push('the words lie on the court'); if (s.height < 76) out.push(`a small court: ${s.height}`);
      const n = box(m.querySelector('.fp-clock')), x = box(m.querySelector('.fp-next')), k = box(m.querySelector('.fp-name')); if (x.right > n.left || k.right > n.left) out.push('words on the clock'); return out; });
    assert(!bad.length, `${size}: ${bad.join(' | ')}`); await ctx.close(); }
});
test('a press stops play and clock, reduced motion starts still, and without a connection the icon is there', async () => {
  let { ctx, page } = await open('computer', '/app?court=basketball_half'); await ask(page); await page.waitForTimeout(700); await page.click('.pw-back'); const a = await view(page); await page.waitForTimeout(2300); const b = await view(page); same([b.at, b.clock], [a.at, a.clock], 'it goes on'); await page.click('.pw-back'); await until(page, v => v.clock !== a.clock, 'it does not go on'); await ctx.close();
  ({ ctx, page } = await open('computer', '/app?court=basketball_half', { still: true })); await ask(page); const c = await view(page); await page.waitForTimeout(2300); const d = await view(page); same([d.at, d.clock], [c.at, c.clock], 'it moves by itself'); await ctx.close();
  ({ ctx, page } = await open('iPhone', '/app?court=basketball_half', { before: c => c.route(/\/plays\//, r => r.abort()) })); await page.evaluate(() => showFeaturePreview('session')); await page.waitForTimeout(500); assert(await page.locator('#paywall-hero-icon').isVisible() && !await page.locator('.fp-run').count(), 'without a connection'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});

const SESSION = JSON.stringify([{ id: 1, ts: 1, name: 'Tuesday', plays: [{ kind: 'warmup', name: 'Warm-up', duration: 10 }] }]);
const marks = page => page.evaluate(() => { const c = (e, p) => { const s = getComputedStyle(e, p); return s.content === 'none' || s.display === 'none' ? '' : s.content.replace(/"/g, ''); }; const b = document.getElementById('btn-sessions'); return [c(b, '::after'), c(document.getElementById('library-to-session'), '::after'), b.getAttribute('aria-label')]; });
const start = (page, plan) => page.evaluate(p => window.__updatePro(p !== '', p === 'club'), plan);
test('"New" stands on Training for Pro and Club until it has been opened once', async () => {
  for (const plan of ['pro', 'club']) for (const way of ['#btn-sessions', '#library-to-session']) {
    const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await start(page, plan); same(await marks(page), ['New', 'New', 'Training, new'], `${plan} before`);
    assert(!await page.evaluate(() => document.querySelector('.modal-backdrop.open')), 'something opened by itself');
    await page.evaluate(q => document.querySelector(q).click(), way); await page.locator('#modal-session.open').waitFor(); same(await marks(page), ['', '', 'Training'], `${plan} after ${way}`);
    await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); await start(page, plan); same(await marks(page), ['', '', 'Training'], 'the next visit'); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
test('nobody else sees it: without Pro, with a session already, on a shared play', async () => {
  let { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await start(page, ''); same(await marks(page), ['', '', 'Training'], 'without Pro'); await start(page, 'pro'); same((await marks(page))[0], 'New', 'they took Pro');
  await page.evaluate(() => { document.body.classList.add('share-view'); markSessions(); }); same((await marks(page))[0], '', 'on a shared play'); await ctx.close();
  ({ ctx, page } = await open('iPhone', '/app?court=basketball_half', { storage: { courtdraw_sessions_guest: SESSION } })); await start(page, 'pro'); same(await marks(page), ['', '', 'Training'], 'has a session'); await ctx.close();
});
test('the mark is readable, lies on no word and moves no button, on every screen', async () => {
  for (const theme of ['dark', 'light']) for (const size of ['smallest phone', 'iPhone', 'Duo', 'iPad', 'computer', 'phone on its side']) {
    const { ctx, page } = await open(size, '/app?court=basketball_half', { theme }); await bars(page); await start(page, 'pro');
    const at = () => page.evaluate(() => [...document.querySelectorAll('#toolbar .tb-btn')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    const on = await at(), r = await page.evaluate(() => { const b = document.getElementById('btn-sessions'), s = getComputedStyle(b, '::after'), B = b.getBoundingClientRect(), word = b.querySelector('span:not(.icon)').getBoundingClientRect(); return { pos: s.position, low: B.top + parseFloat(s.top) + parseFloat(s.height), word: word.top, right: parseFloat(s.right), size: parseFloat(s.fontSize), ink: s.color, ground: s.backgroundColor }; });
    assert(r.pos === 'absolute' && r.right >= 0 && r.low <= r.word + 1.5 && r.size >= 9 && r.ink !== r.ground, `${size}: ${JSON.stringify(r)}`);
    await page.evaluate(() => { localStorage.setItem('cd_sessions_opened', '1'); markSessions(); }); same(await at(), on, `${size}: the buttons`); await ctx.close(); }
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
