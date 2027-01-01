// The window "Your Pro Plan" when the plan can go from monthly to yearly: what it
// says, its buttons, and what happens when the bank or the network says no.
// What the function asks Stripe: tests/monthly-to-yearly.mjs.
//
// Run: node tests/yearly-window.mjs [part of a test name]      ENGINES=chromium,webkit
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
const tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (a, b, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
// Signed in as `who`; the record of the account is whatever the test says it is.
const FIREBASE = `
const none = () => ({}), later = async () => ({ exists: () => false, data: none, docs: [], forEach() {}, empty: true });
const who = localStorage.getItem('test_who') || 'u1', user = who === 'none' ? null : { uid: who, email: 'coach@example.com', emailVerified: true, providerData: [], getIdToken: async () => 'token' };
export const initializeApp = none, getFirestore = none, collection = none, arrayUnion = none, onSnapshot = () => () => {};
export const doc = (db, ...at) => at.join('/');
export const getDoc = async at => { if (at !== 'users/' + who) return later(); const d = await (await fetch('/test-record')).json(); return { exists: () => true, data: () => d }; };
export const getAuth = () => ({ currentUser: user, authStateReady: async () => {} });
export const onAuthStateChanged = (a, cb) => { window.testAuth = cb; setTimeout(() => cb(user), 0); return () => {}; };
export const getDocs = later, setDoc = later, updateDoc = later, deleteDoc = later, signOut = later, signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;
const answered = JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() });
const KNOWN = { cd_welcomed: '1', cd_board_hint: '1', cd_zoom_hint: '1', cd_players_hint: '1', cd_guest_note: '1', pwa_banner_dismissed: '1', cd_return_prompt_shown: '1', courtdraw_privacy_choice: answered,
  courtdraw_visits: JSON.stringify({ n: 3, seen: Date.now() }) };
const PHONE = [390, 844], SMALL = [320, 568], SIDE = [844, 390], COMPUTER = [1280, 800];
const PRO = { plan: 'pro', username: 'c' }, URL_OPEN = BASE + '/robots.txt?invoice';
const MONTHLY = { state: 'monthly', month: '€6', year: '€49', from: 9 }, PREVIEW = { state: 'preview', at: 1800439200, due: 4494, pay: '€44.94', year: '€49', rest: '€4.06', date: '20 January 2028' };
const DONE = { state: 'done', year: '€49', date: '20 January 2028' }, OPEN = { state: 'open', url: URL_OPEN };
const OFFER = 'You pay €6 a month. A year is €49, so it is cheaper from the ninth month. What is left of this month counts.';

let browser, engine;
// `answers`: what the function says to each step; a number is an error, a list is one after the other.
async function coach(answers, { size = PHONE, storage = {}, record = PRO } = {}) {
  const [width, height] = size, touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', locale: 'en-US' });
  const v = { ctx, asked: [], wrong: [], wait: 0 };
  await ctx.addInitScript(s => { for (const [k, x] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, x); }, { ...KNOWN, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(BASE + '/test-record', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(record) }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, async r => {
    if (!r.request().url().endsWith('/api/change-to-yearly')) return r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' });
    const body = r.request().postDataJSON(); v.asked.push(body); let a = answers[body.step]; if (Array.isArray(a)) a = a.length > 1 ? a.shift() : a[0];
    if (v.wait) await new Promise(ok => setTimeout(ok, v.wait));
    return typeof a === 'number' ? r.fulfill({ status: a, body: '{}' }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify(a) });
  });
  const page = v.page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => v.wrong.push(e.message));
  await page.goto(BASE + '/app?court=tennis_singles', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('.player-token') && window.__planState); await page.waitForTimeout(500);
  await page.locator('#pro-badge').click(); await page.waitForTimeout(400); return v;
}
const says = page => page.evaluate(() => { const b = document.getElementById('yearly'); return b && b.getClientRects().length ? [...b.querySelectorAll('p')].filter(p => p.getClientRects().length).map(p => p.textContent.trim()) : null; });
const buttons = page => page.locator('#yearly button').allTextContents();
const press = async (page, name) => { await page.locator('#yearly').getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(300); };
const isUp = page => page.evaluate(() => document.getElementById('modal-pro-upgrade').classList.contains('open'));
const told = page => page.evaluate(() => dataLayer.filter(e => e[0] === 'event' && String(e[1]).startsWith('yearly_')).map(e => e[1]));

test('he pays monthly: the offer, and two buttons of the same size', async () => {
  const v = await coach({ look: MONTHLY }); same(await says(v.page), [OFFER]); same(await buttons(v.page), ['Change to yearly', 'Stay monthly']);
  const [a, b] = await v.page.locator('#yearly button').evaluateAll(l => l.map(x => x.getBoundingClientRect()).map(r => [r.width, r.height])); same(a, b, 'size'); assert(a[1] >= 44, `height ${a[1]}`);
  same([v.asked, v.wrong, await told(v.page)], [[{ step: 'look' }], [], ['yearly_offer_shown']]); await v.ctx.close();
});
test('nobody else sees it, and the window is as before', async () => {
  for (const a of [{ state: 'none' }, 502]) { const v = await coach({ look: a }); same([await says(v.page), await isUp(v.page), await told(v.page)], [null, true, []], JSON.stringify(a)); assert(await v.page.getByRole('button', { name: 'Manage billing' }).first().isVisible()); await v.ctx.close(); }
});
test('before he pays he sees the amount, the next date and the terms', async () => {
  const v = await coach({ look: MONTHLY, preview: PREVIEW }); await press(v.page, 'Change to yearly');
  same(await says(v.page), ['Today you pay €44.94. That is €49 for a year, less €4.06 for what is left of this month.', 'The next payment is €49 on 20 January 2028, and then every year until you cancel: Manage billing.', 'The Terms apply. Withdraw from contract']);
  same(await buttons(v.page), ['Pay €44.94', 'Stay monthly']); same(await v.page.locator('#yearly a').evaluateAll(l => l.map(a => [a.textContent, a.getAttribute('href')])), [['Terms', '/terms.html'], ['Withdraw from contract', '/withdraw']]);
  const [a, b] = await v.page.locator('#yearly button').evaluateAll(l => l.map(x => x.getBoundingClientRect()).map(r => [r.width, r.height])); same(a, b, 'size'); same(v.asked.map(x => x.step), ['look', 'preview'], 'paid already'); await v.ctx.close();
});
test('without a sum from Stripe it names the amount alone', async () => {
  const v = await coach({ look: MONTHLY, preview: { ...PREVIEW, rest: '' } }); await press(v.page, 'Change to yearly'); same((await says(v.page))[0], 'Today you pay €44.94.'); await v.ctx.close();
});
test('he pays what he saw, once, however often he taps', async () => {
  const v = await coach({ look: MONTHLY, preview: PREVIEW, pay: DONE }); await press(v.page, 'Change to yearly'); v.wait = 600;
  await v.page.locator('#yearly button').first().dblclick(); await v.page.waitForTimeout(200); same(await v.page.locator('#yearly button:enabled').count(), 0, 'buttons while it pays'); await v.page.waitForTimeout(900);
  same(v.asked.slice(2), [{ step: 'pay', at: PREVIEW.at, due: PREVIEW.due }], 'asked'); same(await says(v.page), ['Done. You are on the yearly plan. The next payment is €49 on 20 January 2028.']); same(await buttons(v.page), ['OK']);
  same(await told(v.page), ['yearly_offer_shown', 'yearly_tapped', 'yearly_done']); await press(v.page, 'OK'); same(await isUp(v.page), false); await v.ctx.close();
});
test('closed and opened again while it pays: it does not start from the beginning', async () => {
  const v = await coach({ look: MONTHLY, preview: PREVIEW, pay: DONE }); await press(v.page, 'Change to yearly'); v.wait = 1200; await press(v.page, 'Pay €44.94');
  await v.page.locator('#modal-pro-upgrade .modal-close').click(); await v.page.locator('#pro-badge').click(); await v.page.waitForTimeout(1500);
  same(v.asked.map(a => a.step), ['look', 'preview', 'pay']); same((await says(v.page))[0], 'Done. You are on the yearly plan. The next payment is €49 on 20 January 2028.'); await v.ctx.close();
});
test('"Stay monthly" closes the window and asks for nothing', async () => {
  for (const steps of [[], ['Change to yearly']]) { const v = await coach({ look: MONTHLY, preview: PREVIEW }); for (const s of steps) await press(v.page, s); await press(v.page, 'Stay monthly'); same(await isUp(v.page), false); assert(!v.asked.some(a => a.step === 'pay')); await v.ctx.close(); }
});
test('the bank wants a word: still monthly, and the way to finish or to leave it', async () => {
  const v = await coach({ look: [MONTHLY, OPEN], preview: PREVIEW, pay: OPEN, stay: MONTHLY }); await press(v.page, 'Change to yearly'); await press(v.page, 'Pay €44.94');
  same(await says(v.page), ['The payment is not through yet, so you are still on monthly. Your bank may want a confirmation from you, or another card.']); same(await buttons(v.page), ['Finish the payment', 'Stay monthly']);
  await press(v.page, 'Stay monthly'); same([v.asked.at(-1), await isUp(v.page)], [{ step: 'stay' }, false], 'taken back');
  await v.page.locator('#pro-badge').click(); await v.page.waitForTimeout(400); await press(v.page, 'Finish the payment'); await v.page.waitForURL(u => u.search === '?invoice'); await v.ctx.close();
});
test('another amount than before: he sees it and decides again', async () => {
  const v = await coach({ look: MONTHLY, preview: PREVIEW, pay: { ...PREVIEW, at: 1800442800, due: 4500, pay: '€45', rest: '€4', changed: true } }); await press(v.page, 'Change to yearly'); await press(v.page, 'Pay €44.94');
  same((await says(v.page)).slice(0, 2), ['The amount is a little different now. Nothing was charged.', 'Today you pay €45. That is €49 for a year, less €4 for what is left of this month.']); same((await buttons(v.page))[0], 'Pay €45'); await v.ctx.close();
});
test('the card is refused: he is told that nothing was charged', async () => {
  const v = await coach({ look: MONTHLY, preview: PREVIEW, pay: { ...PREVIEW, refused: true } }); await press(v.page, 'Change to yearly'); await press(v.page, 'Pay €44.94');
  same(await says(v.page), ['Your bank said no. Nothing was charged, and you are still on monthly. To use another card: Manage billing.']); same(await buttons(v.page), ['OK']); await v.ctx.close();
});
test('no answer: before the payment try again, after it look first, with the same payment', async () => {
  const v = await coach({ look: MONTHLY, preview: [502, PREVIEW], pay: [502, DONE] }); await press(v.page, 'Change to yearly');
  same([await says(v.page), await buttons(v.page)], [['Stripe does not answer. Nothing has changed.'], ['Try again', 'Stay monthly']]); await press(v.page, 'Try again'); await press(v.page, 'Pay €44.94');
  same([await says(v.page), await buttons(v.page)], [['We do not know yet if the payment went through. Please look again. You will not pay twice.'], ['Look again']]); await press(v.page, 'Look again');
  const pays = v.asked.filter(a => a.step === 'pay'); same([pays.length, pays[0]], [2, pays[1]]); same((await says(v.page))[0].slice(0, 5), 'Done.'); await v.ctx.close();
});
test('it fits on every screen, light and dark, and everything can be read and reached', async () => {
  for (const size of [PHONE, SMALL, SIDE, COMPUTER]) for (const theme of ['light', 'dark']) {
    const v = await coach({ look: MONTHLY, preview: PREVIEW }, { size, storage: { courtdraw_theme: theme } });
    for (const step of ['offer', 'preview']) { if (step === 'preview') await press(v.page, 'Change to yearly');
      const bad = await v.page.evaluate(() => { const box = document.getElementById('yearly'), sheet = box.closest('.modal-sheet').getBoundingClientRect(); return [...box.querySelectorAll('p, button')].filter(e => { const r = e.getBoundingClientRect(); return r.left < sheet.left || r.right > sheet.right + 1 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.textContent); });
      same(bad, [], `${size} ${theme} ${step}`); if (process.env.SHOTS) await v.page.screenshot({ path: `${process.env.SHOTS}/${size[0]}-${theme}-${step}.png` }); await v.page.locator('#yearly button').last().click({ trial: true }); }
    await v.ctx.close();
  }
});

const only = process.argv[2] || '', chosen = tests.filter(t => t.name.includes(only));
let failed = 0;
for (engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  try { browser = await pw[engine].launch(); } catch (e) { if (process.env.CI) { failed++; console.log(`✗ ${engine} did not start: ${e.message.split('\n')[0]}`); } else console.log(`- ${engine} is not installed here`); continue; }
  const queue = [...chosen];
  await Promise.all([1, 2, 3].map(async () => { for (let t; (t = queue.shift());) {
    try { await t.fn(); console.log(`✓ ${engine}: ${t.name}`); } catch (e) { failed++; console.log(`✗ ${engine}: ${t.name}\n    ${String(e.message).split('\n').slice(0, 4).join('\n    ')}`); } } }));
  await browser.close();
}
srv.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
