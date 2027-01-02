// Our pages on Instagram, Facebook and X: plain links in the footer of every
// page, one entry in the menu of the board, and one quiet line after somebody
// has shared or exported a play, once per device. Nothing is loaded from there.
//
// Run: node tests/follow-links.mjs [part of a test name]      ENGINES=chromium,webkit
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { attempt } from './lib/why.mjs';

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

const US = { instagram: 'https://www.instagram.com/courtdraw.app/', facebook: 'https://www.facebook.com/1169087319612529', x: 'https://x.com/CourtDraw' };
const PHONE = [390, 844], TABLET = [820, 1180], COMPUTER = [1440, 900], SIZES = [PHONE, TABLET, COMPUTER];
const LINE = 'Get a new play every week on Instagram';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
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
const answered = choice => JSON.stringify({ v: 1, choice, at: new Date().toISOString() });
const KNOWN = { cd_welcomed: '1', cd_board_hint: '1', cd_zoom_hint: '1', cd_players_hint: '1', cd_guest_note: '1', pwa_banner_dismissed: '1', cd_return_prompt_shown: '1', courtdraw_free_court: 'handball' };
let browser, engine;
async function open([width, height], at, { choice = 'no', storage = {} } = {}) {
  const touch = Math.min(width, height) < 1000 && width < 1400;
  const ctx = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript(s => {
    for (const [k, v] of Object.entries(s)) if (v !== null && localStorage.getItem(k) === null) localStorage.setItem(k, v);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true, writable: true });
  }, { ...(choice ? { courtdraw_privacy_choice: answered(choice) } : {}), ...KNOWN, ...storage });
  const asked = [];
  await ctx.route(u => u.origin !== BASE, r => { asked.push(r.request().url()); return r.abort(); });
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(BASE + at, { waitUntil: 'domcontentloaded' });
  return { ctx, page, asked };
}
async function board(size, options, at = '/app?court=handball') {
  const got = await open(size, at, options);
  await got.page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome && window.__getFormations);
  await got.page.waitForTimeout(700); return got;
}
const line = page => page.evaluate(() => { const c = document.getElementById('mc-card'), a = document.getElementById('follow-line'); return !!a && c.classList.contains('show') && a.getClientRects().length > 0 && getComputedStyle(c).visibility === 'visible' ? a.textContent.trim() : ''; });
const seen = page => page.waitForFunction(() => document.getElementById('follow-line')?.getClientRects().length > 0, null, { timeout: 6000 });
const gone = page => page.waitForFunction(() => !document.getElementById('follow-line').getClientRects().length, null, { timeout: 6000 });
const share = page => page.evaluate(() => shareBoard());
// The message after the first share offers Pro: closed here, so that the line can follow.
const closeOffer = page => page.locator('#toast.upgrade-toast.show #toast-dismiss-btn').click();
const clicks = page => page.evaluate(() => dataLayer.map(a => [...a]).filter(a => a[0] === 'event' && a[1] === 'follow_click').map(a => `${a[2].network} ${a[2].place}`));
const stay = page => page.evaluate(() => addEventListener('click', e => { if (e.target.closest('a[href]')) e.preventDefault(); }));
const plain = (tag, network) => tag.includes(`href="${US[network]}"`) && /target="_blank"/.test(tag) && /rel="noopener"/.test(tag) && /aria-label="CourtDraw on [^"]+, opens in a new tab"/.test(tag) && tag.includes(`data-follow="${network}"`);
const linksIn = html => [...html.matchAll(/<a\b[^>]*data-follow[^>]*>/g)].map(m => m[0]);

const all = (dir = '') => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? all(path.join(dir, e.name)) : e.name.endsWith('.html') ? [path.join(dir, e.name)] : []);

test('every page with a footer has the row, with the three plain links', () => {
  const pages = all().filter(f => /<footer\b/.test(read(f)));
  assert(pages.length >= 57, `${pages.length} pages`);
  for (const f of pages) {
    const foot = read(f).match(/<footer\b[\s\S]*?<\/footer>/)[0], links = linksIn(foot);
    assert(foot.includes('New plays every week'), `${f}: no row`);
    assert(links.length === 3 && Object.keys(US).every((n, i) => plain(links[i], n)), `${f}: ${links.join('\n')}`);
    assert(links.every(a => /data-place="footer"/.test(a)), `${f}: the place`);
  }
}, true);
test('the rows are what the script writes, in the pages and in what makes pages', async () => {
  const { withFollow, PLACES } = await import('../scripts/follow-links.mjs');
  for (const f of PLACES(ROOT)) assert(withFollow(read(f)) === read(f), `${f} is not up to date: run node scripts/follow-links.mjs`);
}, true);
test('nothing of theirs is built in, and no link where somebody pays or in an e-mail', () => {
  for (const f of all()) assert(!/(src|srcset)="[^"]*(instagram|facebook|twitter|x)\.com/.test(read(f)) && !/platform\.(twitter|x|instagram)\.com|fb-(like|page|follow)/.test(read(f)), f);
  for (const f of ['login.html', 'success.html', 'join-club.html', 'netlify/functions/send-email.js']) assert(!/data-follow|instagram\.com|x\.com\/CourtDraw/.test(read(f)), f);
  const app = read('courtdraw-app.html'), wall = app.slice(app.indexOf('id="modal-paywall"')); assert(!/data-follow/.test(wall.slice(0, wall.indexOf('<!-- Modal:'))), 'the paywall');
}, true);
test('the homepage names the three pages for search engines', () => {
  const org = [...read('index.html').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const d = JSON.parse(m[1]); return d['@graph'] || [d]; }).find(x => x['@type'] === 'Organization');
  assert(JSON.stringify(org.sameAs) === JSON.stringify(Object.values(US)), JSON.stringify(org.sameAs));
}, true);

test('the row can be read and tapped, on a phone, a tablet and a computer', async () => {
  for (const size of [[320, 640], ...SIZES, 'large text']) for (const at of ['/', '/tennis-tactics-board/', '/guides/', '/pe-teachers/', '/match-day/', '/terms.html', '/community.html']) {
    const { ctx, page, asked } = await open(size === 'large text' ? [320, 640] : size, at); if (size === 'large text') await page.addStyleTag({ content: 'html{font-size:32px!important}' }); await page.waitForTimeout(150);
    const got = await page.evaluate(() => { const box = e => e.getBoundingClientRect(), a = [...document.querySelectorAll('footer a[data-follow]')], first = box(a[0]);
      return { small: a.filter(e => box(e).width < 44 || box(e).height < 44).map(e => e.textContent), out: a.filter(e => box(e).left < 0 || box(e).right > innerWidth).length, rows: new Set(a.map(e => Math.round(box(e).top))).size, font: Math.min(...a.map(e => parseFloat(getComputedStyle(e).fontSize))), names: a.map(e => e.textContent.trim()).join() }; });
    const where = `${at} ${size}`;
    assert(got.names === 'Instagram,Facebook,X', `${where}: ${got.names}`); assert(!got.small.length, `${where}: small ${got.small}`); assert(!got.out && (got.rows === 1 || size === 'large text'), `${where}: ${JSON.stringify(got)}`);
    assert(got.font >= 13, `${where}: ${got.font}px`);
    assert(!asked.some(u => /instagram|facebook|twitter|\/\/x\.com/.test(u)), `${where}: asked ${asked}`); await ctx.close();
  }
});
test('a click is counted with the network and the place, and only after Accept', async () => {
  for (const [choice, sent] of [['yes', true], ['no', false], [null, false]]) {
    const { ctx, page, asked } = await open(COMPUTER, '/', { choice }); await page.waitForTimeout(300); await stay(page);
    for (const n of Object.keys(US)) await page.locator(`footer a[data-follow=${n}]`).click();
    assert((await clicks(page)).join() === 'instagram footer,facebook footer,x footer', (await clicks(page)).join());
    assert(asked.some(u => /googletagmanager/.test(u)) === sent, `${choice}: ${asked}`);
    if (choice === null) { await page.click('#pc-no'); await page.waitForTimeout(200); assert(!asked.some(u => /googletagmanager|google-analytics/.test(u)), `after Refuse: ${asked}`); }
    await ctx.close();
  }
  const { ctx, page } = await open(COMPUTER, '/community.html'); await stay(page); await page.locator('footer a[data-follow=x]').click();
  assert(!page.wrong.length, `a page without trackers: ${page.wrong}`); await ctx.close();
});

test('board: "Follow us" in the menu opens a window with the three links, for everybody', async () => {
  for (const size of [...SIZES, [844, 390]]) for (const plan of ['free', 'club']) {
    const { ctx, page } = await board(size); if (plan === 'club') await page.evaluate(() => { state.isClub = true; });
    if (!(await page.locator('#btn-follow').isVisible())) await page.click('#tb-more-toggle');
    const entry = page.locator('#btn-follow'); assert((await entry.innerText()).includes('Follow us'), 'the word'); await entry.scrollIntoViewIfNeeded(); await entry.click(); await page.waitForTimeout(350);
    const links = await page.evaluate(() => [...document.querySelectorAll('#modal-follow.open a[data-follow]')].map(a => { const b = a.getBoundingClientRect(); return [a.dataset.follow, a.href, a.target, a.rel, a.getAttribute('aria-label'), b.width >= 44 && b.height >= 44 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth]; }));
    assert(links.length === 3 && links.every(([n, href, target, rel, label, fits]) => href === US[n] && target === '_blank' && rel === 'noopener' && /^CourtDraw on .+, opens in a new tab$/.test(label) && fits), `${size}: ${JSON.stringify(links)}`);
    await stay(page); for (const [n] of links) await page.locator(`#modal-follow a[data-follow=${n}]`).click();
    assert((await clicks(page)).join() === 'instagram board_menu,facebook board_menu,x board_menu', (await clicks(page)).join());
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); assert(!(await page.locator('#modal-follow.open').count()), 'Escape'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
  }
});

test('after a share: one line in its own strip, never over the board', async () => {
  for (const size of [...SIZES, [360, 740], [844, 390]]) {
    const { ctx, page } = await board(size); const where = `${size}`;
    await share(page); await page.waitForTimeout(900); assert(!(await line(page)), `${where}: together with the offer`);
    await closeOffer(page); await seen(page); await page.waitForTimeout(400);
    assert(await line(page) === LINE, `${where}: "${await line(page)}"`);
    const got = await page.evaluate(() => { const box = e => e.getBoundingClientRect(), a = box(document.getElementById('follow-line')), c = box(document.getElementById('mc-card')), x = box(document.querySelector('#mc-card .mc-x')), svg = box(document.getElementById('court-svg'));
      const range = document.createRange(); range.selectNodeContents(document.getElementById('follow-line'));
      const under = [...document.querySelectorAll('.player-token')].filter(p => { const b = box(p); return b.top < c.bottom && b.bottom > c.top && b.right > c.left && b.left < c.right; }).length;
      const hit = document.elementFromPoint(a.x + 40, a.y + a.height / 2);
      return { link: a.height, x: [x.width, x.height], lines: new Set([...range.getClientRects()].map(r => Math.round(r.top))).size, board: box(document.getElementById('board-area')).top - c.bottom, under, covered: hit?.id !== 'follow-line', tool: [...document.querySelectorAll('#mc-text, #mc-link')].some(e => e.getClientRects().length) }; });
    assert(got.link >= 44 && got.x.every(v => v >= 44) && got.lines === 1, `${where}: ${JSON.stringify(got)}`); assert(got.board > -1 && !got.under && !got.covered && !got.tool, `${where}: ${JSON.stringify(got)}`);
    assert(plain(await page.evaluate(() => document.getElementById('follow-line').outerHTML), 'instagram'), 'the link');
    await stay(page); await page.locator('#follow-line').click(); assert((await clicks(page)).join() === 'instagram after_share', (await clicks(page)).join());
    assert(!page.wrong.length, page.wrong.join()); await ctx.close();
  }
});
test('once per device: closed, or gone by itself, it never comes back', async () => {
  const { ctx, page } = await board(PHONE); await share(page); await closeOffer(page); await seen(page);
  await page.locator('#mc-card .mc-x').click(); await gone(page);
  await share(page); await page.waitForTimeout(3500); assert(!(await line(page)), 'after the next share');
  await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome); await page.waitForTimeout(500);
  await share(page); await page.waitForTimeout(600); await closeOffer(page).catch(() => {}); await page.waitForTimeout(1500); assert(!(await line(page)), 'in the next visit'); await ctx.close();
  const b = await board(PHONE); await b.page.evaluate(() => sessionStorage.setItem('cd_free_share_line', '1')); await share(b.page); await seen(b.page);
  await b.page.waitForFunction(() => !document.getElementById('follow-line').getClientRects().length, null, { timeout: 20000 }); await b.ctx.close();
});
test('after a picture and after a print, not when either failed', async () => {
  for (const size of [PHONE, COMPUTER]) {
    const png = await board(size); await png.page.evaluate(() => exportPNG()); await seen(png.page); await stay(png.page); await png.page.locator('#follow-line').click();
    assert((await clicks(png.page)).join() === 'instagram after_export', (await clicks(png.page)).join()); await png.ctx.close();
    const pdf = await board(size); await pdf.page.evaluate(() => { state.isPro = true; return exportPDF(); }); await pdf.page.bringToFront(); await seen(pdf.page); await pdf.ctx.close();
    const bad = await board(size); await bad.page.evaluate(async () => { state.isPro = true; window.open = () => null; await exportPDF(); }); await bad.page.waitForTimeout(1500); assert(!(await line(bad.page)), 'the window was blocked'); await bad.ctx.close();
  }
  const { ctx, page } = await board(PHONE); await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: async () => { throw Object.assign(new Error('closed'), { name: 'AbortError' }); }, configurable: true }); return shareBoard(); });
  await page.waitForTimeout(1500); assert(!(await line(page)), 'the share sheet was closed'); await ctx.close();
});
test('never with a paywall or another window, and never together with another message', async () => {
  const quiet = page => page.evaluate(() => sessionStorage.setItem('cd_free_share_line', '1'));
  for (const id of ['modal-paywall', 'modal-share-account', 'modal-library']) {
    const { ctx, page } = await board(PHONE); await quiet(page);
    if (!(await page.locator('#' + id).count())) { await ctx.close(); continue; }
    await share(page); await page.evaluate(w => openModal(w), id); await page.waitForTimeout(1800); assert(!(await line(page)), `${id} is open`);
    await page.evaluate(w => closeModal(w), id); await seen(page);
    await page.evaluate(() => openPaywall('test')); await gone(page); await ctx.close();
  }
  const { ctx, page } = await board(PHONE); await quiet(page); await share(page); await seen(page);
  await page.evaluate(() => showUpgradeToast('test', 'See Pro', () => {}, 0)); await gone(page); await ctx.close();
  const c = await board(PHONE, { choice: null }); await quiet(c.page); await share(c.page); await c.page.waitForTimeout(1500); assert(!(await line(c.page)), 'with the cookie question');
  await c.page.click('#pc-no'); await seen(c.page); await c.ctx.close();
});
test('the install banner goes first, the line follows when it is closed', async () => {
  const { ctx, page } = await board(PHONE, { storage: { pwa_banner_dismissed: null } });
  await page.evaluate(() => { sessionStorage.setItem('cd_free_share_line', '1'); window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })); }); await share(page);
  await page.waitForFunction(() => document.getElementById('pwa-banner').classList.contains('visible')); await page.waitForTimeout(1200); assert(!(await line(page)), 'both at once');
  await page.click('#pwa-banner-close'); await seen(page); await ctx.close();
});
test('a closed offer is gone: it catches no tap', async () => {
  const { ctx, page } = await board(PHONE); await share(page); await closeOffer(page); await page.waitForTimeout(500);
  assert(await page.evaluate(() => getComputedStyle(document.getElementById('toast')).pointerEvents) === 'none'); await ctx.close();
});
test('it lends the strip of the free tools and gives it back', async () => {
  const later = { courtdraw_free_court: 'tennis_singles', courtdraw_visits: JSON.stringify({ n: 3, seen: Date.now() }) };
  const { ctx, page } = await board(PHONE, { storage: later }, '/app?court=tennis_singles'); await page.evaluate(() => sessionStorage.setItem('cd_free_share_line', '1'));
  const tool = () => page.evaluate(() => document.getElementById('mc-card').classList.contains('show') && document.getElementById('mc-link').getClientRects().length > 0);
  assert(await tool(), 'the card for Match Chart'); await share(page); await seen(page); assert(!(await tool()), 'both at once');
  await page.locator('#mc-card .mc-x').click(); await gone(page); assert(await tool(), 'the card is back');
  assert(await page.evaluate(() => localStorage.getItem('courtdraw_matchchart_dismissed') !== '1'), 'closing the line said no to Match Chart'); await ctx.close();
});
test("a visitor on somebody else's board does not get the line", async () => {
  const { ctx, page } = await board(PHONE); await page.evaluate(() => { sessionStorage.setItem('cd_free_share_line', '1'); document.body.classList.add('share-view'); shareBoard(); });
  await page.waitForTimeout(1500); assert(!(await line(page))); await ctx.close();
});

const only = process.argv[2] || '', chosen = tests.filter(t => t.name.includes(only));
let failed = 0;
// attempt(): WebKit on GitHub now and then stops drawing a page; then once more, and the log says so.
const run = async (t, label) => { const error = await attempt(t, label.split(':')[0], browser); if (error) failed++; console.log(error ? `✗ ${label}${t.name}\n    ${error}` : `✓ ${label}${t.name}`); };
for (const t of chosen.filter(t => t.files)) await run(t, '');
if (chosen.some(t => !t.files)) for (engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  try { browser = await pw[engine].launch(); } catch (e) { if (process.env.CI) { failed++; console.log(`✗ ${engine} did not start: ${e.message.split('\n')[0]}`); } else console.log(`- ${engine} is not installed here`); continue; }
  const queue = chosen.filter(t => !t.files);
  await Promise.all([1, 2, 3].map(async () => { for (let t; (t = queue.shift());) await run(t, `${engine}: `); }));
  await browser.close();
}
srv.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
