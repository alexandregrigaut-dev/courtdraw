// The board on a phone: what has to be in reach, what must not be covered,
// how the free court is chosen, and which counts are shown.
//
// The real page in Chromium, Firebase and GA4 left out.
//
// Run: node tests/phone-board.mjs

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
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();


async function open([width, height], storage = {}, query = '') {
  const touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { cd_welcomed: '1', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  const page = await ctx.newPage();
  await page.goto(BASE + '/courtdraw-app.html' + query);
  await page.waitForFunction(() => document.querySelector('.player-token'));
  await page.waitForTimeout(500);
  return { ctx, page };
}
// The bars hide themselves after a few seconds, so the tests set the state they
// want instead of racing the timer.
const setBars = (page, on) => page.evaluate(async (on) => {
  document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id));
  const cls = innerWidth > innerHeight ? 'ls-chrome-visible' : 'pt-chrome-visible';
  if (window.__bars) clearInterval(window.__bars);
  const set = () => document.body.classList.toggle(cls, on);
  set(); window.__bars = setInterval(set, 20);
  await new Promise(r => setTimeout(r, 450));
}, on);
// Is the middle of this element the thing a finger would hit?
const reachable = (page, sel) => page.evaluate((sel) => {
  const e = document.querySelector(sel), b = e.getBoundingClientRect();
  if (b.left < 0 || b.right > innerWidth || b.top < -4 || b.bottom > innerHeight + 4) return 'off screen';
  const t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
  return t && (t === e || e.contains(t)) ? 'ok' : 'covered by ' + (t && (t.id || t.className));
}, sel);
// One finished arrow, as the canvas makes it.
async function draw(page) {
  await page.addStyleTag({ content: '.player-token{pointer-events:none!important}#mc-card{display:none!important}' });
  await page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); setTool('arrow'); });
  const b = await page.locator('#drawing-canvas').boundingBox();
  const x = b.x + b.width * 0.4, y = b.y + b.height * 0.4;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + 40, y + 40, { steps: 4 }); await page.mouse.move(x + 80, y + 60, { steps: 4 }); await page.mouse.up();
}
const free = (page) => page.evaluate(() => [state.freeCourt, localStorage.getItem('courtdraw_free_court') || null, state.objects.length]);
const pick = async (page, id) => { await page.evaluate((id) => switchCourt(id, false), id); await page.waitForTimeout(350); };

const PHONES = [[320, 640], [390, 844], [430, 932]], SIDEWAYS = [[568, 320], [667, 375], [844, 390]];

test('Save and Share are on screen without scrolling the toolbar', async () => {
  for (const size of [...PHONES, ...SIDEWAYS]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'football_full' });
    await setBars(page, true);
    for (const sel of ['#btn-save', '#btn-share']) for (const at of [0, 500, 9999]) {
      await page.evaluate((x) => { document.getElementById('toolbar').scrollLeft = x; }, at);
      const r = await reachable(page, sel);
      assert(r === 'ok', `${size} ${sel} scrolled ${at}: ${r}`);
    }
    await ctx.close();
  }
});

test('the court name is shown in full, whatever the court', async () => {
  for (const size of [...PHONES, ...SIDEWAYS, [1280, 800]]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'football_full' });
    const cut = await page.evaluate(() => COURTS.filter(c => {
      setCourtChip(c); const e = document.getElementById('court-name-chip');
      return !e.textContent.includes(c.name) || e.scrollWidth > e.clientWidth;
    }).map(c => c.id));
    assert(!cut.length, `${size}: ${cut}`);
    await ctx.close();
  }
});

test('the Match Chart card leaves the account button, Upgrade, the menu and its own X clear', async () => {
  for (const size of [...PHONES, ...SIDEWAYS, [1280, 800]]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'padel' });
    await page.evaluate(() => document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)));
    assert(await page.isVisible('#mc-card'), `${size}: the card is not shown`);
    if (size[0] < 1000) await setBars(page, false);
    if (size[0] < 1000) for (const sel of ['#pt-top-hint', '#mc-card .mc-x']) {
      const r = await reachable(page, sel); assert(r === 'ok', `${size} bars hidden, ${sel}: ${r}`);
    }
    await setBars(page, true);
    for (const sel of ['#btn-account', '#pro-badge', '#court-name-chip', '#mc-card .mc-x', '#mc-link']) {
      const r = await reachable(page, sel); assert(r === 'ok', `${size} ${sel}: ${r}`);
    }
    await page.click('#mc-card .mc-x');
    assert(!(await page.isVisible('#mc-card')), `${size}: X did not close it`);
    await ctx.close();
  }
});

test('the trial button comes right after the title and needs no scrolling', async () => {
  for (const size of [...PHONES, ...SIDEWAYS, [1280, 800]]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'padel' });
    await page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); openPaywall(null, 'upgrade_badge'); });
    await page.waitForTimeout(300);
    const r = await reachable(page, '#modal-paywall .modal-body > .pw-cta-primary');
    assert(r === 'ok', `${size}: ${r}`);
    const order = await page.evaluate(() => [...document.querySelectorAll('#modal-paywall .modal-body > *')].map(e => e.className).filter(Boolean));
    assert(order.join().startsWith('pw-hero,pw-cta-primary,pw-sec-row,pw-grid'), order.join());
    await ctx.close();
  }
});

test('looking at courts decides nothing; the first drawing decides the free court', async () => {
  const { ctx, page } = await open([1280, 800]);
  await pick(page, 'padel'); await pick(page, 'football_full');
  assert((await free(page))[0] === null, 'a court was taken before anything was drawn');
  await draw(page);
  const [now, stored, n] = await free(page);
  assert(n === 1, `drew ${n}`);
  assert(now === 'football_full' && stored === 'football_full', `free court is ${now}/${stored}`);
  await page.evaluate(() => { state.objects = []; openCourtPicker(); });
  assert(await page.locator('.court-card.locked').count() > 30, 'the other courts are not locked');
  await ctx.close();
});

test('the Whiteboard never becomes the free court, and Pro takes none', async () => {
  const a = await open([1280, 800]);
  await pick(a.page, 'whiteboard'); await draw(a.page);
  const w = await free(a.page);
  assert(w[2] === 1 && w[0] === null, `Whiteboard: ${w}`);
  await a.ctx.close();
  const b = await open([1280, 800], { courtdraw_pro: '1' });
  await b.page.evaluate(() => { state.isPro = true; });
  await pick(b.page, 'padel'); await b.page.evaluate(() => { state.isPro = true; }); await draw(b.page);
  const p = await free(b.page);
  assert(p[2] === 1 && p[0] === null, `Pro: ${p}`);
  await b.ctx.close();
});

test('someone who already has a free court keeps it', async () => {
  const { ctx, page } = await open([1280, 800], { courtdraw_free_court: 'handball' });
  assert((await page.evaluate(() => state.courtId)) === 'handball', 'did not open on it');
  await draw(page);
  await pick(page, 'whiteboard'); await draw(page);
  assert((await free(page))[0] === 'handball', String(await free(page)));
  await ctx.close();
});

test('nothing covers a drawing that comes back', async () => {
  for (const seen of [{}, { cd_welcomed: '1' }]) {
    const { ctx, page } = await open([390, 844], seen);
    await pick(page, 'basketball_full');
    await page.evaluate(() => { state.objects = [{ type: 'line', color: '#fff', lineWidth: 3, points: [[100, 100], [300, 300]] }]; state.freeCourt = null; saveToStorage(); saveBoardDraft(); });
    await page.reload();
    await page.waitForFunction(() => state.objects.length === 1);
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => ({ court: state.courtId, open: [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id) }));
    assert(r.court === 'basketball_full' && !r.open.length, JSON.stringify(r));
    await ctx.close();
  }
});

test('a new visitor with no drawing still gets the picker', async () => {
  const { ctx, page } = await open([390, 844]);
  assert(await page.isVisible('#modal-court-picker'), 'no picker');
  await ctx.close();
});

test('load counts are the real ones, and none is shown for zero', async () => {
  const { realLoadCount } = require(path.join(ROOT, 'netlify/functions/_play-count.js'));
  const cases = [
    [{ authorUid: 'courtdraw-team', saveCount: 12 }, 0], [{ seeded: true, saveCount: 8 }, 0],
    [{ authorName: 'CourtDraw Team', saveCount: 47 }, 0], [{ authorUid: 'courtdraw-team', saveCount: 15, loadCount: 3 }, 3],
    [{ authorUid: 'u1', saveCount: 12 }, 12], [{ authorUid: 'u1' }, 0], [{ authorUid: 'u1', saveCount: -4 }, 0], [{ authorUid: 'u1', saveCount: '9' }, 0],
  ];
  for (const [play, want] of cases) assert(realLoadCount(play) === want, JSON.stringify(play) + ' gave ' + realLoadCount(play));
  const mk = (id, n) => ({ id, name: id, courtId: 'football_full', sport: 'Football', authorName: 'coach', authorUid: 'u1', saveCount: n, objects: [], tokens: [], phases: [] });
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route(/\/api\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [mk('none', 0), mk('one', 1), mk('two', 2)], total: 3 }) }));
  const page = await ctx.newPage();
  await page.goto(BASE + '/community.html');
  await page.click('.filter-pill[data-sport="all"]');
  await page.waitForSelector('.play-card');
  const shown = await page.$$eval('.play-card', cs => Object.fromEntries(cs.map(c => [c.querySelector('.play-card-name').textContent, c.querySelector('.play-card-saves').textContent])));
  assert(shown.none === '' && shown.one === 'Loaded 1 time' && shown.two === 'Loaded 2 times', JSON.stringify(shown));
  await ctx.close();
});

let failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message}`); }
}
await browser.close(); srv.close();
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
