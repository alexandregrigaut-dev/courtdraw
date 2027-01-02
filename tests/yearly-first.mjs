// The two Pro plans in the Pro window: the year and the month side by side, one trial button
// that takes the chosen one, and the amount in the money of the visitor beside the euro.
//
// The real app and the sign-in page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/yearly-first.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);

let browser;
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1180], computer: [1440, 900], 'phone on its side': [750, 343] };
async function open(size, address, { still = false, js = true, choice = 'no', storage = {}, theme = 'dark', plan = '', zone = 'Europe/Budapest', before } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', timezoneId: zone, reducedMotion: still ? 'reduce' : 'no-preference', javaScriptEnabled: js });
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

const isOpen = (page, id) => page.evaluate(id => document.getElementById(id)?.classList.contains('open') || false, id);
Object.assign(SCREENS, { 'small Android': [360, 640], Duo: [951, 586] });
const PHONES = ['small Android', 'iPhone'], FROM = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Budapest' });   // the time zone that open() gives the page
// Every reason that opens the window, as the app opens it.
const REASONS = {
  'a play that moves': () => watchPlay('basketball_horns', 'board'), 'a court': () => openCourtPaywall('Basketball', 'volleyball'), 'a second training': () => openPaywall('You have your free training. With Pro you plan the whole season. €0 today. Your free training stays, with or without Pro.', 'session_second'),
  'a fourth play': () => openPaywall('You have used your 3 free saves. With Pro you save as many plays as you like.', 'save_cap'), export: () => openPaywall('Pro gives you clean pictures and PDF.', 'export'), 'a second step': () => openPaywall('', 'phase_animation'), 'the button at the top': () => openPaywall('', 'header'),
};
const seen = (page, list) => page.evaluate(list => { const sheet = document.querySelector('#modal-paywall .modal-sheet').getBoundingClientRect(); return list.map(q => { const e = [...document.querySelectorAll(q)].find(x => x.getClientRects().length); if (!e) return `${q} is not there`; const r = e.getBoundingClientRect(), on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return r.top >= sheet.top - 1 && r.bottom <= Math.min(innerHeight, sheet.bottom) + 1 && r.left >= 0 && r.right <= innerWidth && (e.contains(on) || on?.closest('.pw-field')) ? '' : `${q} at ${Math.round(r.top)} to ${Math.round(r.bottom)} of ${innerHeight}`; }).filter(Boolean); }, list);
const ask = async (page, why) => { await page.evaluate(why); await page.locator('#modal-paywall.open').waitFor(); await page.waitForTimeout(350); };
const start = async (page, button = '.modal-body > .pw-cta-primary') => { await page.locator(`#modal-paywall ${button}`).first().click(); await page.locator('#paywall-signin').waitFor(); await page.waitForTimeout(120); };

const LINE = (pays, from = FROM) => `You need a card. €0 today, then ${pays} from ${from}. Cancel anytime. We e-mail you 3 days before.`;
const text = async (page, q) => (await page.locator(q).first().innerText()).replace(/\s+/g, ' ').trim();
const picks = page => page.locator('.pw-pick');
const picked = page => page.evaluate(() => document.querySelector('[name="pw-plan"]:checked').value);
const go = '#modal-paywall .modal-body > .pw-cta-primary';

test('the year and the month stand side by side, the same size, with the year chosen', async () => {
  for (const size of Object.keys(SCREENS)) { const { ctx, page } = await open(size, '/app?court=basketball_half'); await ask(page, REASONS['a court']);
    same([await picks(page).count(), await picked(page), (await text(page, '.pw-pick >> nth=0')).toLowerCase(), (await text(page, '.pw-pick >> nth=1')).toLowerCase()], [2, 'proYearly', 'yearly save 32% €49 about €4 a month', 'monthly €6'], size);
    const [a, b] = [await picks(page).nth(0).boundingBox(), await picks(page).nth(1).boundingBox()], t = await page.locator(go).boundingBox(); assert(a.y === b.y && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1 && a.x >= 0 && a.x + a.width < b.x && b.x + b.width <= SCREENS[size][0] && a.height >= 44 && a.y + a.height <= t.y, `${size}: ${JSON.stringify([a, b, t])}`);
    const cut = await picks(page).evaluateAll(l => l.filter(e => [...e.querySelectorAll('*')].some(x => x.getClientRects().length && (x.getBoundingClientRect().right > e.getBoundingClientRect().right + 1))).length); same(cut, 0, `${size}: a card is cut`); same(page.wrong, [], 'errors'); await ctx.close(); }
});
for (const size of PHONES) for (const zone of ['Europe/Budapest', 'Australia/Sydney']) test(`${size}, ${zone}: from every reason the cards, the button and the whole amount are on the first screen`, async () => {
  const { ctx, page } = await open(size, '/app?court=basketball_half', { zone }), wrong = [];
  for (const [name, why] of Object.entries(REASONS)) { await ask(page, why); if (name === 'a play that moves') await page.waitForFunction(() => document.querySelector('.pw-step').textContent); await page.waitForTimeout(150); wrong.push(...(await seen(page, ['.pw-pick', go, '.pw-card-line'])).map(w => `${name}: ${w}`)); await page.evaluate(() => closeModal('modal-paywall')); }
  same(wrong, [], 'not seen'); await ctx.close();
});
test('the line says the whole amount of the chosen plan, and the button takes that plan to the account step', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { choice: 'yes' });
  await ask(page, REASONS.export); same(await text(page, '.pw-card-line'), LINE('€49 every year'), 'the year'); await picks(page).nth(1).tap(); same([await picked(page), await text(page, '.pw-card-line')], ['proMonthly', LINE('€6 every month')], 'the month');
  await start(page); assert((await text(page, '#paywall-signin-sub')).startsWith(`€0 today. €6 every month from ${FROM}`), await text(page, '#paywall-signin-sub')); same(await page.evaluate(() => localStorage.getItem('courtdraw_pending_checkout')), 'proMonthly', 'the plan that waits');
  await page.click('.pw-to-plans'); same([await picked(page), await text(page, '.pw-card-line')], ['proMonthly', LINE('€6 every month')], 'after going back'); await picks(page).nth(0).tap(); await start(page); assert((await text(page, '#paywall-signin-sub')).startsWith(`€0 today. €49 every year from ${FROM}`), 'the year in the account step');
  same((await events(page, 'plan_selected')).map(e => [e.plan, e.source]), [['monthly', 'export'], ['yearly', 'export']], 'plan_selected'); same((await events(page, 'upgrade_cta_click')).map(e => e.plan), ['proMonthly', 'proYearly'], 'upgrade_cta_click');
  await page.evaluate(() => closeModal('modal-paywall')); await ask(page, REASONS['a court']); same(await picked(page), 'proYearly', 'the next time'); await ctx.close();
});
test('with the keyboard: one group, the arrows change the plan, and what is chosen is seen without colour', async () => {
  const { ctx, page } = await open('computer', '/app?court=basketball_half'); await ask(page, REASONS['a court']); same(await page.getByRole('radiogroup', { name: 'Pro plan' }).getByRole('radio').count(), 2, 'the group');
  await page.getByRole('radio', { name: /^Yearly/ }).focus(); await page.keyboard.press('ArrowRight'); same([await picked(page), await text(page, '.pw-card-line')], ['proMonthly', LINE('€6 every month')], 'arrow');
  const marks = () => picks(page).evaluateAll(l => l.map(e => [getComputedStyle(e.querySelector('.pw-tick'), '::after').content, getComputedStyle(e.querySelector('.pw-pick-card')).borderTopWidth])); const [a, b] = await marks(); assert(a[0] !== b[0] && /✓/.test(b[0]) && a[1] === b[1], JSON.stringify([a, b]));
  const ring = await picks(page).nth(1).locator('.pw-pick-card').evaluate(e => getComputedStyle(e).outlineStyle); same(ring, 'solid', 'the focus is seen');
  // Not every browser counts the arrows of such a group as the keyboard, so the group knows it itself; a finger leaves no ring.
  same(await page.locator('.pw-picks').evaluate(e => e.classList.contains('keys')), true, 'the group knows the keyboard'); await picks(page).nth(0).click(); same(await page.locator('.pw-picks').evaluate(e => e.classList.contains('keys')), false, 'after a click'); same(await picks(page).nth(0).locator('.pw-pick-card').evaluate(e => getComputedStyle(e).outlineStyle), 'none', 'no ring after a click');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Tab'); same(await page.evaluate(() => document.activeElement.className), 'pw-cta-primary', 'next'); await ctx.close();
});
test('nothing stands twice: one button for the trial of Pro, Club once and below', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'); await ask(page, REASONS['a court']); const all = await page.locator('#modal-paywall button:visible').evaluateAll(l => l.map(b => b.getAttribute('onclick')).filter(x => /startCheckout|startPicked/.test(x))); same(all, ['startPicked()', "startCheckout('club')"], 'buttons');
  same([await page.locator('.pw-sec-btn').count(), /€99/.test(await text(page, '.pw-sec-btn')), await text(page, '.pw-sec-terms')], [1, true, `Free until ${FROM}, then €99 every year`], 'Club'); const c = await page.locator('.pw-sec-btn').boundingBox(), l = await page.locator('.pw-card-line').boundingBox(); assert(c.y > l.y && c.height >= 44 && c.height < 90, JSON.stringify(c)); await ctx.close();
});
test('outside the euro countries the amount stands beside the euro, everywhere in the app and on the sign-in page', async () => {
  const PRICING = Object.fromEntries([...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/(\w{3}): \{ symbol: '([^']+)', proMonthly: (\d+), proYearly: (\d+), club: (\d+)/g)].map(([, c, s, ...n]) => [c, n.map(x => s + x)]));
  for (const [zone, c] of [['Europe/London', 'GBP'], ['America/New_York', 'USD'], ['America/Toronto', 'CAD'], ['Australia/Sydney', 'AUD'], ['Pacific/Auckland', 'AUD'], ['Europe/Paris', null], ['Asia/Tokyo', null]]) {
    const say = (euro, i) => euro + (c ? ` (about ${PRICING[c][i]})` : ''), { ctx, page } = await open('small Android', '/app?court=basketball_half', { zone }), from = await page.evaluate(() => firstPaymentDate()); await ask(page, REASONS['a court']);
    same([(await text(page, '.pw-pick >> nth=0')).toLowerCase(), (await text(page, '.pw-pick >> nth=1')).toLowerCase(), await text(page, '.pw-card-line')], [`yearly save 32% ${say('€49', 1)} about €4 a month`.toLowerCase(), `monthly ${say('€6', 0)}`.toLowerCase(), LINE(`${say('€49', 1)} every year`, from)], zone);
    assert((await text(page, '.pw-sec-terms')).endsWith(`then ${say('€99', 2)} every year`), `${zone}: ${await text(page, '.pw-sec-terms')}`); await start(page); assert((await text(page, '#paywall-signin-sub')).includes(`€0 today. ${say('€49', 1)} every year from`), `${zone}: the account step`);
    const other = await page.evaluate(() => document.querySelector('#modal-pro-upgrade .modal-body').textContent); assert(other.includes(`${say('€99', 2)} a year for up to 10 coaches`), `${zone}: ${other}`);
    for (const [plan, euro, i] of [['proMonthly', '€6', 0], ['proYearly', '€49', 1], ['club', '€99', 2]]) { await page.goto(`${BASE}/login.html?checkout=${plan}`); const said = await page.locator('.card-header p').innerText(); assert(said.includes(`First payment: ${say(euro, i)} on`) && said.trim().endsWith('unless you cancel before. We e-mail you 3 days before.'), `${zone} ${plan}: ${said}`); } await ctx.close(); }
});
test('one word in the app turns the order back', async () => {
  const turned = ctx => ctx.route(/\/app(\?|$)/, r => { const html = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8'), was = "const FIRST_PLAN = 'proYearly';"; assert(html.split(was).length === 2, 'the switch'); return r.fulfill({ contentType: 'text/html', body: html.replace(was, "const FIRST_PLAN = 'proMonthly';") }); });
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { before: turned }); await ask(page, REASONS['a court']); same([await picked(page), await text(page, '.pw-card-line')], ['proMonthly', LINE('€6 every month')], 'chosen'); const [m, y] = [await page.locator('.pw-pick', { hasText: 'Monthly' }).boundingBox(), await page.locator('.pw-pick', { hasText: 'Yearly' }).boundingBox()]; assert(m.x < y.x && m.y === y.y, 'the month is not first'); await ctx.close();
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
