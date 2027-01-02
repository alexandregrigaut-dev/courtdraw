// The sign-in page on a touch screen: we put the cursor nowhere until somebody
// touches a field. The fields themselves are ordinary ones, for the browser and
// for password managers. (Safari on an iPhone may still choose the first field by
// itself when it has a password saved for us: one touch then signs in.)
//
// Run: node tests/login-focus.mjs
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { tried } from './lib/why.mjs';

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

for (const device of ['iPhone', 'open foldable iPhone', 'iPad', 'Android']) test(`${device}: nothing takes the focus by itself`, async () => {
  for (const address of ['/login.html', '/login.html?checkout=proMonthly']) {
    const { ctx, page } = await open(device, address); await page.waitForTimeout(1200);
    const [used, at] = await page.evaluate(() => [window.used.join(), document.activeElement.tagName]);
    assert(!used && at === 'BODY', `${address}: ${used || at}`); assert(await closed(page) === '', 'closed fields: ' + await closed(page)); await ctx.close();
  }
});
test('a touch on a field starts typing at once', async () => {
  for (const [tab, field] of [['signin', 'email'], ['signin', 'password'], ['signup', 'email'], ['signup', 'password']]) {
    const { ctx, page } = await open('iPhone'); if (tab === 'signup') await page.tap('#tab-signup'); await page.tap(`#${tab}-${field}`); await page.keyboard.type('abc');
    assert(await page.inputValue(`#${tab}-${field}`) === 'abc', `${tab} ${field}: "${await page.inputValue(`#${tab}-${field}`)}"`); await ctx.close();
  }
});

let passed = 0, failed = 0;
for (const engine of ['chromium', 'webkit']) {
  try { browser = await pw[engine].launch(); }
  catch (e) { if (process.env.CI || engine === 'chromium') throw e; console.log(`  – WebKit is not installed here: its ${tests.length} tests did NOT run`); continue; }
  for (const t of tests) try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; } catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
  await browser.close();
}
srv.close(); console.log(`\n${passed}/${passed + failed} passed`); process.exit(failed ? 1 : 0);
