// The way from "Start 7-Day Free Trial" to the payment page, on phones: what a coach has to
// see stands on the first screen, from every reason that opens the window.
//
// Chromium and WebKit, the pages from this folder, Firebase replaced by a stub.
//
// Run: node tests/way-to-pro.mjs [part of a test name]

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
async function open(size, address, { still = false, js = true, choice = 'no', storage = {}, theme = 'dark', plan = '', ua, before } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: still ? 'reduce' : 'no-preference', javaScriptEnabled: js, ...(ua && { userAgent: ua }) });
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
const PHONES = ['small Android', 'iPhone'], FROM = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
// Every reason that opens the window, as the app opens it.
const REASONS = {
  'a play that moves': () => watchPlay('basketball_horns', 'board'), 'a court': () => openCourtPaywall('Basketball', 'volleyball'), 'a second training': () => openPaywall('You have your free training. With Pro you plan the whole season. €0 today. Your free training stays, with or without Pro.', 'session_second'),
  'a fourth play': () => openPaywall('You have used your 3 free saves. With Pro you save as many plays as you like.', 'save_cap'), export: () => openPaywall('Pro gives you clean pictures and PDF.', 'export'), 'a second step': () => openPaywall('', 'phase_animation'), 'the button at the top': () => openPaywall('', 'header'),
};
const seen = (page, list) => page.evaluate(list => { const sheet = document.querySelector('#modal-paywall .modal-sheet').getBoundingClientRect(); return list.map(q => { const e = [...document.querySelectorAll(q)].find(x => x.getClientRects().length); if (!e) return `${q} is not there`; const r = e.getBoundingClientRect(), on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return r.top >= sheet.top - 1 && r.bottom <= Math.min(innerHeight, sheet.bottom) + 1 && r.left >= 0 && r.right <= innerWidth && (e.contains(on) || on?.closest('.pw-field')) ? '' : `${q} at ${Math.round(r.top)} to ${Math.round(r.bottom)} of ${innerHeight}`; }).filter(Boolean); }, list);
const ask = async (page, why) => { await page.evaluate(why); await page.locator('#modal-paywall.open').waitFor(); await page.waitForTimeout(350); };
const start = async (page, button = '.modal-body > .pw-cta-primary') => { await page.locator(`#modal-paywall ${button}`).first().click(); await page.locator('#paywall-signin').waitFor(); await page.waitForTimeout(120); };

for (const size of PHONES) test(`${size}: from every reason, Google, both fields and "Create account" are on the first screen of the account step`, async () => {
  const { ctx, page } = await open(size, '/app?court=basketball_half'), wrong = [];
  for (const [name, why] of Object.entries(REASONS)) {
    await ask(page, why); await page.evaluate(() => { document.querySelector('#modal-paywall .modal-body').scrollTop = 400; }); await page.evaluate(() => document.querySelector('#modal-paywall .modal-body > .pw-cta-primary').click()); await page.waitForTimeout(700);   // the picture of a play comes late
    wrong.push(...(await seen(page, ['#paywall-google-btn', '#paywall-email', '#paywall-password', '#paywall-email-btn', '.pw-signin-title', '.pw-to-plans'])).map(w => `${name}: ${w}`));
    const s = await page.evaluate(() => ({ hero: !!document.querySelector('.pw-hero').getClientRects().length, top: document.querySelector('#modal-paywall .modal-body').scrollTop, focus: document.activeElement?.className }));
    if (s.hero) wrong.push(`${name}: the picture and its headline stay`); if (s.top) wrong.push(`${name}: it opens at ${s.top}`); if (s.focus !== 'pw-signin-title') wrong.push(`${name}: the focus is on "${s.focus}"`);
    await page.evaluate(() => { _backToList = false; closeModal('modal-paywall'); });
  }
  same(wrong, [], 'not seen'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('the account step says the price, the day and the e-mail in few words, for every plan', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half');
  for (const [button, pays, plan] of [['.modal-body > .pw-cta-primary', '€49 every year'], ['.modal-body > .pw-cta-primary', '€6 every month', 'Monthly'], ['.pw-sec-btn', '€99 every year']]) {
    await ask(page, REASONS.export); if (plan) await page.locator('.pw-pick', { hasText: plan }).tap(); await start(page, button); same([(await page.locator('.pw-signin-title').textContent()).replace(/\s+/g, ' '), (await page.locator('#paywall-signin-sub').innerText()).replace(/\s+/g, ' ').trim()], ['Two short steps: your account, then your card', `€0 today. ${pays} from ${FROM}, unless you cancel before. We e-mail you 3 days before. Your board stays as it is.`], button); await page.evaluate(() => closeModal('modal-paywall')); }
  await ctx.close();
});
for (const size of PHONES) test(`${size}: under the trial button it says that a card is needed, on the first screen and only once`, async () => {
  const { ctx, page } = await open(size, '/app?court=basketball_half'), wrong = [];
  for (const [name, why] of Object.entries(REASONS)) { await ask(page, why); if (name === 'a play that moves') await page.waitForFunction(() => document.querySelector('.pw-step').textContent);
    same((await page.locator('.pw-card-line').innerText()).replace(/\s+/g, ' '), `You need a card. €0 today, then €49 every year from ${FROM}. Cancel anytime. We e-mail you 3 days before.`, name); wrong.push(...(await seen(page, ['.modal-body > .pw-cta-primary', '.pw-card-line'])).map(w => `${name}: ${w}`));
    const at = await page.evaluate(() => [document.querySelector('.modal-body > .pw-cta-primary'), document.querySelector('.pw-card-line'), document.querySelector('.pw-free-box')].map(e => Math.round(e.getBoundingClientRect().top))); if (name === 'a play that moves') assert(at[0] < at[1] && at[1] < at[2], `the order: ${at}`);
    await page.evaluate(() => closeModal('modal-paywall')); }
  same(wrong, [], 'not seen'); await ctx.close();
});
test('"Back to plans" stands at the top, leads back, and is only there in the account step', async () => {
  for (const size of ['smallest phone', 'iPhone', 'phone on its side', 'Duo', 'iPad', 'computer']) { const { ctx, page } = await open(size, '/app?court=basketball_half'); await ask(page, REASONS['a court']); same(await page.locator('.pw-to-plans').isVisible(), false, `${size}: among the plans`);
    await start(page); const b = page.locator('.pw-to-plans'), r = await b.boundingBox(), t = await page.locator('.pw-signin-title').boundingBox(), x = await page.locator('#modal-paywall .modal-close').boundingBox(); assert(r.height >= 44 && r.y + r.height <= t.y + 1 && r.x + r.width <= x.x, `${size}: ${JSON.stringify([r, t, x])}`);
    await b.click(); same(await page.evaluate(() => [!!document.getElementById('paywall-signin').getClientRects().length, !!document.querySelector('.pw-hero h2').getClientRects().length, document.querySelector('#modal-paywall .modal-body').scrollTop, document.getElementById('modal-paywall').contains(document.activeElement)]), [false, true, 0, true], `${size}: back`); same(await b.isVisible(), false, `${size}: still there`); same(page.wrong, [], 'errors'); await ctx.close(); }
});
test('each step is counted once, with the reason of the window', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half', { choice: 'yes' }); await ask(page, REASONS['a court']); await start(page);
  await page.evaluate(() => { window.__signInWithGoogleInline = async () => ({ outcome: 'dismissed' }); window.__googleReady = true; paywallUngateGoogleButton(); }); await page.click('#paywall-google-btn'); await page.waitForTimeout(150);
  for (const [name, n] of [['paywall_shown', 1], ['upgrade_cta_click', 1], ['signin_shown', 1], ['signin_method_click', 1], ['signin_success', 0]]) { const e = await events(page, name); same([e.length, e.every(x => x.source === 'locked_court')], [n, true], name); }
  await ctx.close();
});

test('a second court: its name, what stays free, and that court on top, moving where a play of it is free', async () => {
  for (const size of ['small Android', 'iPhone', 'iPad', 'computer']) for (const [free, id, title, why, moves] of [['Basketball', 'volleyball', 'Draw on the Volleyball Court', 'Basketball stays yours, free. Pro opens volleyball and all other courts.', true], ['Tennis (Singles)', 'american_football', 'Draw on the American Football Court', 'Tennis Singles stays yours, free. Pro opens American Football and all other courts.', true], ['Football / Soccer', 'squash', 'Draw on the Squash Court', 'Football stays yours, free. Pro opens squash and all other courts.', true], ['Football / Soccer', 'badminton_doubles', 'Draw on the Badminton Doubles Court', 'Football stays yours, free. Pro opens badminton doubles and all other courts.', false]]) {
    const { ctx, page } = await open(size, '/app?court=basketball_half'); await page.evaluate(([f, i]) => openCourtPaywall(f, i), [free, id]); await page.locator('#modal-paywall.open').waitFor(); same([await page.textContent('#paywall-hero-title'), await page.textContent('#paywall-reason')], [title, why], id);
    const at = () => page.evaluate(() => document.querySelector('.pw-back > svg')?.innerHTML || ''), a = await at(); assert(a && await page.locator('.pw-back > svg').isVisible() && !await page.locator('#paywall-hero-icon').isVisible(), `${size}, ${id}: no picture`);
    if (moves) { await page.waitForFunction(() => document.querySelector('.pw-back [data-ball]')); const b = await at(); for (let k = 0; k < 60 && await at() === b; k++) await page.waitForTimeout(100); assert(await at() !== b, `${id} stands still`); } else { await page.waitForTimeout(600); same(await at(), a, 'another court'); }
    same([await page.evaluate(() => document.querySelector('.pw-step').getClientRects().length), await seen(page, ['.pw-pick', '.modal-body > .pw-cta-primary', '.pw-card-line'])], [0, []], `${size}, ${id}`); same(page.wrong, [], 'errors'); await ctx.close(); }
});
// An iPhone inside Instagram, before the cookie question is answered: the smallest screen most people from our ads have.
for (const where of ['Instagram', 'Safari']) test(`390x560 in ${where}, the cookie question open: from every reason the line about the card and the whole account step are in view`, async () => {
  SCREENS.short = [390, 560]; const { ctx, page } = await open('short', '/app?court=basketball_half', { storage: { courtdraw_privacy_choice: '' }, ua: where === 'Instagram' ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0 (iPhone15,2; iOS 18_5)' : undefined }), wrong = []; await page.locator('#pc-bar').waitFor();
  for (const [name, why] of Object.entries(REASONS)) {
    await ask(page, why); await page.waitForTimeout(700); const high = await page.evaluate(() => document.querySelector('.pw-back')?.getBoundingClientRect().height || 0); if (high > 93) wrong.push(`${name}: the picture is ${Math.round(high)} high`);
    wrong.push(...(await seen(page, ['.modal-body > .pw-cta-primary', '.pw-card-line'])).map(w => `${name}: ${w}`)); await start(page); await page.waitForTimeout(200);
    wrong.push(...(await seen(page, ['.pw-to-plans', '.pw-signin-title', '#paywall-signin-sub', ...(where === 'Safari' ? ['#paywall-google-btn'] : []), '#paywall-email', '#paywall-password', '#paywall-email-btn', ...(/moves|court/.test(name) ? ['.pw-then'] : [])])).map(w => `${name}, account: ${w}`)); await page.evaluate(() => closeModal('modal-paywall')); }
  same(wrong, [], 'not seen'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('the account step names the play or the court they came for, and nothing else', async () => {
  const { ctx, page } = await open('iPhone', '/app?court=basketball_half'), then = () => page.evaluate(() => { const e = document.querySelector('.pw-then'); return e?.getClientRects().length ? e.textContent : ''; });
  for (const [why, line] of [[() => watchPlay('basketball_spain', 'board'), 'Then: Spain Pick and Roll'], [() => openCourtPaywall('Basketball', 'volleyball'), 'Then: the Volleyball court'], [() => openCourtPaywall('Basketball', 'tennis_singles'), 'Then: the Tennis Singles court'], [REASONS['a second training'], ''], [REASONS['the button at the top'], '']]) {
    await ask(page, why); same(await then(), '', 'among the plans'); await start(page); same(await then(), line, String(why)); await page.evaluate(() => closeModal('modal-paywall')); }
  await ask(page, REASONS['a court']); await page.evaluate(() => { closeModal('modal-paywall'); startCheckout('club'); }); await page.locator('#paywall-signin').waitFor(); same(await then(), '', 'a court they have left'); await ctx.close();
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
