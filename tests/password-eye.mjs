// The eye in the password fields: sign in, create account, and the account form
// in the paywall. No account is made here and nothing leaves this machine.
//
// Run: node tests/password-eye.mjs [part of a name]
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
const BASE = `http://127.0.0.1:${srv.address().port}`, SECRET = 'Zebra-crossing-77';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
let browser;
const PLACES = {
  'sign in': { url: '/login.html', field: '#signin-password', email: '#signin-email', send: '#signin-btn', keep: ['signin-password', 'password', 'current-password'] },
  'create account': { url: '/login.html?mode=signup', tab: '#tab-signup', field: '#signup-password', email: '#signup-email', send: '#signup-btn', keep: ['signup-password', 'password', 'new-password'] },
  'the paywall': { url: '/courtdraw-app.html?court=padel', app: true, field: '#paywall-password', email: '#paywall-email', send: '#paywall-email-btn', keep: ['paywall-password', null, 'new-password'] },
};
async function open(place, { phone, size = phone ? [390, 760] : [1280, 800], theme, choice = 'no' } = {}) {
  const p = PLACES[place], ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, serviceWorkers: 'block', ...(phone ? { userAgent: IPHONE, hasTouch: true } : {}) });
  await ctx.addInitScript(([theme, choice]) => { localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice, at: new Date().toISOString() })); localStorage.setItem('cd_welcomed', '1'); if (theme) localStorage.setItem('courtdraw_theme', theme); }, [theme, choice]);
  const asked = []; ctx.on('request', r => asked.push(r.url() + ' ' + (r.postData() || '')));
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(5000); page.asked = asked; await page.goto(BASE + p.url, { waitUntil: 'load' });
  if (p.app) { await page.waitForFunction(() => document.querySelector('.player-token')); if (theme) await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme); await page.evaluate(() => { showPaywallSignIn('proMonthly', 'test'); window.sent = 0; window.paywallEmailSubmit = e => { e.preventDefault(); sent++; return false; }; }); }
  else { if (p.tab) await page.click(p.tab); await page.evaluate(() => { window.sent = 0; window.handleSignin = window.handleSignup = e => { e.preventDefault(); sent++; }; }); }
  const eye = page.locator(`.pw-field:has(${p.field}) button`); await eye.waitFor();
  return { ctx, page, p, eye, field: page.locator(p.field), tap: () => phone ? eye.tap() : eye.click(), use: () => phone ? page.tap(p.field) : page.click(p.field) };
}
const now = (page, field) => page.evaluate(f => { const i = document.querySelector(f), b = i.closest('.pw-field').querySelector('button'); return { type: i.type, value: i.value, at: [i.selectionStart, i.selectionEnd].join('-'), used: document.activeElement === i,
  on: document.activeElement === b, label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'), slash: getComputedStyle(b.querySelector('.slash')).display !== 'none', sent: window.sent }; }, field);
const isHidden = s => s.type === 'password' && s.label === 'Show password' && s.pressed === 'false' && !s.slash;
const isShown = s => s.type === 'text' && s.label === 'Hide password' && s.pressed === 'true' && s.slash;

for (const place of Object.keys(PLACES)) for (const phone of [false, true]) test(`${place}, ${phone ? 'iPhone' : 'computer'}: show and hide keep the text, the focus and the cursor, and send nothing`, async () => {
  const { ctx, page, p, field, tap, use } = await open(place, { phone });
  let s = await now(page, p.field); assert(isHidden(s), 'at the start: ' + JSON.stringify(s));
  await use(); await page.keyboard.type(SECRET); await field.evaluate(i => i.setSelectionRange(5, 5));
  for (const want of [isShown, isHidden, isShown]) {
    await tap(); await page.waitForTimeout(80); s = await now(page, p.field);
    assert(want(s) && s.value === SECRET && s.used && s.at === '5-5' && s.sent === 0, JSON.stringify(s));
  }
  await page.keyboard.type('!'); s = await now(page, p.field); assert(s.value === SECRET.slice(0, 5) + '!' + SECRET.slice(5), 'typing went on at another place: ' + s.value);
  await field.evaluate(i => i.setSelectionRange(2, 6)); await tap(); await page.waitForTimeout(80); s = await now(page, p.field); assert(s.at === '2-6', 'the marked part: ' + s.at);
  await ctx.close();
});

test('a tap on the eye with no field in use opens no keyboard', async () => {
  for (const place of Object.keys(PLACES)) {
    const { ctx, page, p, tap } = await open(place, { phone: true }), before = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
    await tap(); await page.waitForTimeout(80); const s = await now(page, p.field), after = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
    assert(isShown(s) && !s.used && !/INPUT/.test(after) && (after === before || s.on), `${place}: ${before} -> ${after} ${JSON.stringify(s)}`); await ctx.close();
  }
});

test('hidden again when the form is sent', async () => {
  for (const place of Object.keys(PLACES)) {
    const { ctx, page, p, tap, use } = await open(place);
    // The type of the field at the moment the page takes the form.
    await page.evaluate(([f, app]) => { const take = e => { e.preventDefault(); sent++; window.typeThen = document.querySelector(f).type; return false; }; if (app) window.paywallEmailSubmit = take; else window.handleSignin = window.handleSignup = take; }, [p.field, p.app]);
    await page.fill(p.email, 'coach@example.com'); await use(); await page.keyboard.type(SECRET); if (place === 'create account') await page.check('#terms-accepted');
    for (const send of [() => page.click(p.send), async () => { await use(); await page.keyboard.press('Enter'); }]) {
      await tap(); assert(isShown(await now(page, p.field)), `${place}: not shown`); await send(); await page.waitForTimeout(80);
      const s = await now(page, p.field); assert(isHidden(s) && s.sent > 0 && s.value === SECRET && await page.evaluate(() => typeThen) === 'password', `${place}: ${JSON.stringify(s)}`);
    }
    await ctx.close();
  }
});

test('hidden again when the tab or the form is changed, and when the page comes back', async () => {
  const change = { 'sign in': ['#tab-signup', '#tab-signin'], 'create account': ['#tab-signin', '#tab-signup'], 'the paywall': ['#paywall-mode-toggle'] };
  for (const place of Object.keys(PLACES)) {
    const { ctx, page, p, tap } = await open(place), away = () => page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    const ways = { change: async () => { for (const c of change[place]) await page.click(c); }, 'another app': away, 'the back button': () => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))) };
    if (p.app) Object.assign(ways, { 'back to plans': () => page.evaluate(() => { hidePaywallSignIn(); showPaywallSignIn('proMonthly', 'test'); }), close: () => page.evaluate(() => { closeModal('modal-paywall'); showPaywallSignIn('proMonthly', 'test'); }) });
    for (const [name, go] of Object.entries(ways)) { await page.fill(p.field, SECRET); await tap(); assert(isShown(await now(page, p.field)), `${place}: not shown`); await go(); const s = await now(page, p.field); assert(isHidden(s), `${place}, ${name}: ${JSON.stringify(s)}`); }
    await ctx.close();
  }
});

test('with the keyboard: Tab reaches the eye, Space and Enter turn it, the form is not sent', async () => {
  for (const place of Object.keys(PLACES)) {
    const { ctx, page, p, field, eye } = await open(place); await page.fill(p.email, 'coach@example.com'); await page.fill(p.field, SECRET);
    // Safari has buttons in the Tab order only when the person has switched that on.
    if (browser.browserType().name() === 'webkit') await eye.focus(); else { await field.focus(); await page.keyboard.press('Tab'); }
    assert((await now(page, p.field)).on, `${place}: Tab does not reach it`);
    for (const [key, want] of [['Space', isShown], ['Enter', isHidden]]) { await page.keyboard.press(key); const s = await now(page, p.field); assert(want(s) && s.on && s.sent === 0 && s.value === SECRET, `${place}, ${key}: ${JSON.stringify(s)}`); }
    const line = await eye.evaluate(b => { const c = getComputedStyle(b); return c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2; }); assert(line, `${place}: the focus cannot be seen`); await ctx.close();
  }
});

test('the button is 44 px, inside the right end, and leaves the text its room, on every size', async () => {
  for (const place of Object.keys(PLACES)) for (const size of [[320, 640], [390, 760], [844, 390], [740, 800]]) for (const theme of PLACES[place].app ? ['light', 'dark'] : [null]) {
    const { ctx, page, p, field, eye } = await open(place, { phone: true, size, theme }), at = `${place} ${size} ${theme || ''}: `; await field.scrollIntoViewIfNeeded();
    const m = await field.evaluate(i => { const b = i.closest('.pw-field').querySelector('button'), r = e => { const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom, w: x.width, h: x.height }; }, c = getComputedStyle(i);
      const pen = document.createElement('canvas').getContext('2d'); pen.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
      return { i: r(i), b: r(b), pad: parseFloat(c.paddingRight), room: i.getBoundingClientRect().width - parseFloat(c.borderLeftWidth) - parseFloat(c.borderRightWidth) - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), hint: pen.measureText(i.placeholder).width, font: parseFloat(c.fontSize), wide: document.documentElement.scrollWidth <= innerWidth, colour: getComputedStyle(b).color }; }).catch(async e => { throw new Error(at + e.message); });
    assert(m.b.w >= 44 && m.b.h >= 44, at + `${m.b.w} x ${m.b.h}`); assert(m.b.r <= m.i.r + .5 && m.b.l > m.i.l && Math.abs((m.b.t + m.b.b) / 2 - (m.i.t + m.i.b) / 2) < 1, at + 'its place ' + JSON.stringify(m));
    // The font of the sign-in page does not load here, and a machine's own can be wider: "At least 8 characters"
    // is 152.6 px in Plus Jakarta Sans at 16 px. The field in the paywall has the font of the device.
    if (place === 'create account') m.hint = 152.6 * m.font / 16;
    assert(m.i.r - m.pad <= m.b.l + 1.5, at + 'over the text'); assert(m.hint <= m.room, at + `the words in the field are cut: ${m.hint} in ${m.room}`); assert(m.font >= 16 && m.wide, at + `${m.font}px, page fits: ${m.wide}`);
    if (process.env.SHOTS && size[0] < 800) { await page.tap(p.field); await page.keyboard.type(SECRET); await eye.tap(); await page.screenshot({ path: path.join(process.env.SHOTS, `eye-${place.replace(/ /g, '-')}-${size[0]}-${theme || 'x'}.png`) }); }
    await ctx.close();
  }
});

test('for the browser and password managers the fields are the same as before', async () => {
  for (const place of Object.keys(PLACES)) {
    const { ctx, page, p, field, tap } = await open(place), read = () => field.evaluate(i => [i.id, i.getAttribute('name'), i.getAttribute('autocomplete')]);
    assert(JSON.stringify(await read()) === JSON.stringify(p.keep), `${place}: ${await read()}`); await tap(); assert(JSON.stringify(await read()) === JSON.stringify(p.keep), `${place}, shown: ${await read()}`);
    // While it is shown it is a text field: no corrections, no capitals, no spelling service.
    assert(await field.evaluate(i => i.getAttribute('autocapitalize') === 'off' && i.getAttribute('autocorrect') === 'off' && i.getAttribute('spellcheck') === 'false'), `${place}: may be corrected`);
    // A value that comes from the browser stays through the change.
    await field.evaluate((i, v) => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, SECRET); await tap(); await tap(); assert(await field.inputValue() === SECRET, place); await ctx.close();
  }
});

test('the password goes nowhere: not to statistics, the console, storage or an address', async () => {
  for (const place of Object.keys(PLACES)) {
    const { ctx, page, p, tap, use } = await open(place, { choice: 'yes' }), said = []; page.on('console', m => said.push(m.text()));
    await use(); await page.keyboard.type(SECRET); await tap(); await tap(); await tap(); await page.waitForTimeout(300);
    const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, window.dataLayer ? [...window.dataLayer].map(a => { try { return JSON.stringify(Array.from(a)); } catch { return ''; } }) : '', window.fbq?.queue?.map(a => JSON.stringify(Array.from(a)))]));
    assert(![...said, ...page.asked, kept, page.url()].some(t => t.includes(SECRET)), `${place}: it is in there`); await ctx.close();
  }
});

let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.includes(process.argv[2] || ''));
for (const engine of ['chromium', 'webkit']) {
  try { browser = await pw[engine].launch(); }
  catch (e) { if (process.env.CI || engine === 'chromium') throw e; console.log(`  – WebKit is not installed here: its ${wanted.length} tests did NOT run`); continue; }
  const queue = [...wanted];
  await Promise.all([1, 2, 3].map(async () => { for (let t; (t = queue.shift());) try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; } catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; } }));
  await browser.close();
}
srv.close(); console.log(`\n${passed}/${passed + failed} passed`); process.exit(failed ? 1 : 0);
