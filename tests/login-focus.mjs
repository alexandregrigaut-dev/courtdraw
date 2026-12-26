// The sign-in page on a touch screen: nothing is in use until somebody touches
// it. On iPhone and iPad the fields also open only with the first touch, so
// that the browser has nothing to fill in by itself over the Google button.
//
// Run: node tests/login-focus.mjs
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), pw = createRequire(import.meta.url)('playwright');
const tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
await new Promise(r => srv.on('listening', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const APPLE = v => `Mozilla/5.0 (${v}) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1`;
const DEVICES = {
  iPhone: { userAgent: APPLE('iPhone; CPU iPhone OS 18_5 like Mac OS X'), viewport: { width: 390, height: 760 }, hasTouch: true },
  'open foldable iPhone': { userAgent: APPLE('iPhone; CPU iPhone OS 18_5 like Mac OS X'), viewport: { width: 740, height: 800 }, hasTouch: true },
  iPad: { userAgent: APPLE('Macintosh; Intel Mac OS X 10_15_7').replace(' Mobile/15E148', ''), viewport: { width: 820, height: 1180 }, hasTouch: true, points: 5 },
  Android: { userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36', viewport: { width: 390, height: 760 }, hasTouch: true },
  computer: { viewport: { width: 1280, height: 800 } },
};
let browser;
async function open(device, address = '/login.html') {
  const { points, ...o } = DEVICES[device], ctx = await browser.newContext({ ...o, serviceWorkers: 'block' });
  if (points) await ctx.addInitScript(n => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => n }), points);
  await ctx.addInitScript(() => { localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() })); window.used = []; document.addEventListener('focusin', e => used.push(e.target.id || e.target.tagName)); });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(5000); await page.goto(BASE + address, { waitUntil: 'load' }); return { ctx, page };
}
const closed = page => page.evaluate(() => [...document.querySelectorAll('form input[type=email], form input[type=password]')].filter(i => i.readOnly).map(i => i.id).join());
const ALL = 'signin-email,signin-password,signup-email,signup-password';

for (const device of ['iPhone', 'open foldable iPhone', 'iPad', 'Android']) test(`${device}: nothing takes the focus by itself`, async () => {
  for (const address of ['/login.html', '/login.html?checkout=proMonthly']) {
    const { ctx, page } = await open(device, address); await page.waitForTimeout(1200);
    const [used, at] = await page.evaluate(() => [window.used.join(), document.activeElement.tagName]);
    assert(!used && at === 'BODY', `${address}: ${used || at}`); assert(await closed(page) === (device === 'Android' ? '' : ALL), 'the fields: ' + await closed(page)); await ctx.close();
  }
});
test('iPhone: the first touch opens the fields of that form and starts typing at once', async () => {
  for (const [tab, field, other, still] of [['signin', 'email', 'password', 'signup-email,signup-password'], ['signin', 'password', 'email', 'signup-email,signup-password'], ['signup', 'email', 'password', 'signin-email,signin-password']]) {
    const { ctx, page } = await open('iPhone'); if (tab === 'signup') await page.tap('#tab-signup');
    await page.tap(`#${tab}-${field}`); await page.keyboard.type('abc');
    assert(await page.inputValue(`#${tab}-${field}`) === 'abc', `${tab} ${field}: "${await page.inputValue(`#${tab}-${field}`)}"`);
    assert(await closed(page) === still, 'still closed: ' + await closed(page)); await page.fill(`#${tab}-${other}`, 'x'); await ctx.close();
  }
});
test('iPhone: a touch on Google, on the tabs or on the page opens no field', async () => {
  const { ctx, page } = await open('iPhone'); await page.tap('h1'); await page.tap('#google-btn', { force: true }); await page.tap('#tab-signup'); await page.tap('#tab-signin');
  assert(await closed(page) === ALL, await closed(page)); await ctx.close();
});
test('iPhone: an empty form is still stopped, and the keyboard of an iPad gets in', async () => {
  let { ctx, page } = await open('iPhone'); await page.evaluate(() => { window.sent = 0; window.handleSignin = e => { e.preventDefault(); sent++; }; });
  await page.tap('#signin-btn'); assert(await page.evaluate(() => sent) === 0 && !/signin/.test(await closed(page)), 'an empty form went out'); await ctx.close();
  ({ ctx, page } = await open('iPad')); await page.evaluate(() => document.getElementById('tab-signup').focus()); await page.keyboard.press('Tab'); await page.keyboard.type('abc');
  assert(await page.inputValue('#signin-email') === 'abc', `"${await page.inputValue('#signin-email')}"`); await ctx.close();
});
test('computer: the fields are open from the start', async () => {
  const { ctx, page } = await open('computer'); assert(await closed(page) === '', await closed(page)); await ctx.close();
});

let passed = 0, failed = 0;
for (const engine of ['chromium', 'webkit']) {
  try { browser = await pw[engine].launch(); }
  catch (e) { if (process.env.CI || engine === 'chromium') throw e; console.log(`  – WebKit is not installed here: its ${tests.length} tests did NOT run`); continue; }
  for (const t of tests) try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; } catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
  await browser.close();
}
srv.close(); console.log(`\n${passed}/${passed + failed} passed`); process.exit(failed ? 1 : 0);
