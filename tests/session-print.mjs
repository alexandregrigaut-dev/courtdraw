// A training session on paper: one upright page for a normal training, A4 and Letter, with
// the plays drawn for a printer, and room to write.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/session-print.mjs [part of a test name]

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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
const same = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);

let browser;
const SCREENS = {
  'smallest phone': [320, 568], iPhone: [390, 664], 'Android phone': [412, 780], iPad: [820, 1106], 'iPad on its side': [1180, 746], Duo: [951, 586], 'Duo, older': [938, 660],
  'iPhone on its side': [750, 343], 'smallest phone on its side': [568, 320], computer: [1440, 900],
};
// Two plays of the coach's own, and a session from before with both of them.
const own = (id, name, courtId) => ({ id, name, courtId, tags: '', notes: '', positions: 2, ts: id, objects: [{ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[300, 300], [500, 200]] }],
  tokens: [{ team: 'blue', label: '1', pct: [0.3, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.4] }] });
const PLAYS = [own(11, 'Thumbs up', 'basketball_half'), own(12, 'Serve and stay', 'tennis_singles')];
const OLD = { id: 5, name: 'Monday', plays: [{ tacticId: 11, duration: 10 }, { tacticId: 12, duration: 0 }], ts: 1000 };
async function open(size = 'computer', { address = '/app?court=basketball_half', plan = 'isPro', theme = 'dark', sessions = [], storage = {}, before = () => {} } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', cd_board_hint: '1', courtdraw_theme: theme,
      courtdraw_tactics_guest: JSON.stringify(PLAYS), courtdraw_sessions_guest: JSON.stringify(sessions), ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  await ctx.addInitScript(() => { window.locks = []; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async kind => { const l = new EventTarget(); l.kind = kind; l.released = false; l.release = async () => { l.released = true; }; locks.push(l); return l; } } }); });
  await before(ctx); const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.asked = []; page.on('pageerror', e => page.wrong.push(e.message)); page.on('request', r => page.asked.push(new URL(r.url()).pathname));
  page.plan = plan; await page.goto(BASE + address); await started(page);
  return { ctx, page };
}
async function started(page) {
  await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInKnown); await page.waitForTimeout(150);
  await page.evaluate(p => { if (p) state[p] = true; }, page.plan);
}
const press = (page, q) => (typeof q === 'string' ? page.locator(q) : q)[page.viewportSize().width === 1440 ? 'click' : 'tap']();
const list = async page => { await page.evaluate(() => openSessionBuilder()); await page.locator('#modal-session.open').waitFor(); };

const FOOTBALL = { id: 1, ts: 1, name: 'U12 Tuesday', target: 60, plays: [{ kind: 'warmup', name: 'Warm-up', duration: 10, note: 'Tag in pairs, then two balls.' }, { libraryId: 'football_give_and_go', duration: 12, note: 'Two touches at most. Change the sides after six minutes.' }, { kind: 'water', name: 'Water break', duration: 2 },
  { libraryId: 'football_overlap_left', duration: 12 }, { libraryId: 'football_third_man', duration: 10 }, { kind: 'game', name: 'Small game 4 v 4', duration: 11, note: 'A goal after a give-and-go counts twice.' }] };
const TENNIS = { id: 2, ts: 2, name: 'Tennis, Thursday group', plays: [{ kind: 'warmup', name: 'Warm-up', duration: 10 }, { libraryId: 'tennis_serve_wide', duration: 15 }, { libraryId: 'tennis_cross_then_line', duration: 15, note: 'Count the balls aloud.' }, { libraryId: 'tennis_doubles_poach', duration: 15 }, { libraryId: 'tennis_approach_volley', duration: 15 }, { kind: 'cooldown', name: 'Cool-down', duration: 5 }] };
const VOLLEYBALL = { id: 3, ts: 3, name: 'Volleyball U16', plays: ['volleyball_w_receive', 'volleyball_pass_set_hit', 'volleyball_quick_middle', 'volleyball_double_block', 'volleyball_pipe', 'volleyball_51_rotation'].map(libraryId => ({ libraryId, duration: 15 })) };
const MM = 96 / 25.4;
async function printed(session, { size = 'computer', plan = 'isPro', storage, before } = {}) {
  const { ctx, page } = await open(size, { sessions: [session], plan, storage, before }); await list(page);
  const [sheet] = await Promise.all([ctx.waitForEvent('page'), press(page, '[title="Print or PDF"]')]); await sheet.locator('main li').first().waitFor();
  return { ctx, page, sheet };
}
// As it lies on paper: 190 mm between the margins.
const onPaper = async sheet => { await sheet.setViewportSize({ width: Math.round(190 * MM), height: 900 }); await sheet.emulateMedia({ media: 'print' }); };
const pagesOf = async (sheet, format) => ((await sheet.pdf({ format, preferCSSPageSize: false, margin: { top: '10mm', bottom: '10mm', left: '10mm', right: '10mm' } })).toString('latin1').match(/\/Type \/Page\b/g) || []).length;
const blocks = sheet => sheet.evaluate(() => [...document.querySelectorAll('main li')].map(li => [li.querySelector('.t').innerText.replace(/\s+/g, ' ').trim(), li.querySelector('h2, strong').innerText.trim(), li.querySelectorAll('svg').length]));

for (const [what, s] of Object.entries({ football: FOOTBALL, tennis: TENNIS, volleyball: VOLLEYBALL })) test(`a normal training is one page, A4 and Letter: ${what}`, async () => {
  const { ctx, sheet } = await printed(s); await onPaper(sheet);
  const high = await sheet.evaluate(() => document.querySelector('main').getBoundingClientRect().height) / MM; assert(high <= 251, `${high} mm high, a Letter page has 259`);
  if (browser.browserType().name() === 'chromium') for (const f of ['A4', 'Letter']) same(await pagesOf(sheet, f), 1, `pages on ${f}`);
  await ctx.close();
});
test('the page begins with the name, the date and the minutes, and every block has its start', async () => {
  const { ctx, sheet } = await printed(FOOTBALL); const top = await sheet.locator('header').innerText();
  assert(/^U12 Tuesday/.test(top) && /57 min$/.test(top.trim()) && top.includes(String(new Date().getFullYear())), top);
  same(await blocks(sheet), [['0′ 10 min', 'Warm-up', 0], ['10′ 12 min', LIBRARY.find(p => p.id === 'football_give_and_go').name, 1], ['22′ 2 min', 'Water break', 0], ['24′ 12 min', 'Overlapping Full-Back', 1], ['36′ 10 min', 'Third-Man Run', 1], ['46′ 11 min', 'Small game 4 v 4', 0]], 'blocks');
  await sheet.fill('input[type=date]', '2027-01-07'); assert(/7/.test(await sheet.locator('.day').innerText()) && /Thursday/.test(await sheet.locator('.day').innerText()), await sheet.locator('.day').innerText()); await ctx.close();
});
test('one sentence for a play: the note of the coach, else its own', async () => {
  const { ctx, sheet } = await printed(FOOTBALL), say = n => sheet.locator('main li').nth(n).innerText(), own = LIBRARY.find(p => p.id === 'football_overlap_left').description;
  const first = await say(1); assert(first.includes('Two touches at most.') && !first.includes('midfielder'), first); assert((await say(3)).includes(own), await say(3)); await ctx.close();
});
test('a block without a drawing takes one line, and every play has room to write', async () => {
  const { ctx, sheet } = await printed(FOOTBALL); await onPaper(sheet);
  const got = await sheet.evaluate(() => [...document.querySelectorAll('main li')].map(li => [li.className, li.getBoundingClientRect().height, li.querySelector('.room')?.getBoundingClientRect().height || 0]));
  for (const [play, high, room] of got) assert(play ? room / MM >= 7.4 : high / MM < 9, `${play || 'line'}: ${high / MM} mm, room ${room / MM} mm`); await ctx.close();
});
test('also with the longest notes six plays are one page', async () => {
  const note = 'Keep the distance and look up before the ball comes, then play it with one touch. '.repeat(4).slice(0, 300), { ctx, sheet } = await printed({ ...VOLLEYBALL, plays: VOLLEYBALL.plays.map(p => ({ ...p, note })) }); await onPaper(sheet);
  const got = await sheet.evaluate(() => [document.querySelector('main').getBoundingClientRect().height, Math.min(...[...document.querySelectorAll('.room')].map(r => r.getBoundingClientRect().height))]); assert(got[0] / MM <= 255 && got[1] / MM >= 7.4, `${got.map(v => v / MM)} mm`); await ctx.close();
});
test('more blocks go on a second page, and none is cut in two', async () => {
  const many = { ...FOOTBALL, plays: [...VOLLEYBALL.plays, ...FOOTBALL.plays, ...TENNIS.plays.slice(0, 3)] }, { ctx, sheet } = await printed(many); await onPaper(sheet);
  const got = await sheet.evaluate(() => [...document.querySelectorAll('main li')].map(li => [getComputedStyle(li).breakInside, li.getBoundingClientRect().height])); same(got.length, 15, 'blocks'); for (const [cut, high] of got) assert(cut === 'avoid' && high / MM < 60, `${cut}, ${high / MM} mm`);
  if (browser.browserType().name() === 'chromium') same(await pagesOf(sheet, 'A4'), 2, 'pages'); await ctx.close();
});
test('the picture is for a printer: light ground, and the teams and lines differ without colours', async () => {
  const { ctx, sheet } = await printed({ ...FOOTBALL, plays: [...FOOTBALL.plays, ...VOLLEYBALL.plays] });
  const got = await sheet.evaluate(async () => { const out = [];
    for (const svg of document.querySelectorAll('main svg')) {
      const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number), copy = svg.cloneNode(true); copy.setAttribute('width', w); copy.setAttribute('height', h);
      const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(copy)); await img.decode();
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h).data; let ink = 0; for (let i = 0; i < d.length; i += 4) ink += 1 - (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      const fills = new Set([...svg.querySelectorAll('circle')].filter(c => c.nextElementSibling?.tagName === 'text').map(c => c.getAttribute('fill')));
      out.push([ink / (w * h), [...fills].sort(), svg.querySelectorAll('[stroke-dasharray="20,12"]').length]);
    } return out; });
  same(got.length, 9, 'pictures'); for (const [ink, fills, dashed] of got) { assert(ink < 0.14, `ink ${ink}`); assert(fills.every(f => ['#fff', '#9f1d1d'].includes(f)) && dashed, `${fills}, ${dashed}`); } await ctx.close();
});
test('every court has a light picture that shows all of it, and the labels can be read', async () => {
  const { ctx, page } = await open('computer'); await list(page); await page.waitForFunction(() => window.printSession);
  const ids = await page.evaluate(() => { const plays = COURTS.map((c, i) => ({ id: 100 + i, name: c.id, courtId: c.id, positions: 2, objects: [], tokens: getDefaultTokensForCourt(c.id) })); state.savedTactics = plays; window.onPaper = { name: 'Courts', plays: plays.map(p => ({ tacticId: p.id, duration: 5 })) }; return plays.map(p => p.name); });
  const [sheet] = await Promise.all([ctx.waitForEvent('page'), page.evaluate(() => exportSessionPDF(onPaper))]); await sheet.locator('main li').first().waitFor(); await onPaper(sheet);
  const bad = await sheet.evaluate(ids => [...document.querySelectorAll('main svg')].flatMap((svg, i) => {
    const out = [], box = svg.getAttribute('viewBox').split(' ').map(Number), all = [...svg.querySelectorAll('rect,line,circle,ellipse,path,text')].filter(e => !e.closest('defs,clipPath') && !e.hasAttribute('clip-path'));
    for (const e of all) { const b = e.getBBox(); if (b.x < box[0] - 3 || b.y < box[1] - 3 || b.x + b.width > box[0] + box[2] + 3 || b.y + b.height > box[1] + box[3] + 3) { out.push(`${ids[i]}: ${e.tagName} is cut`); break; } }
    for (const e of all) for (const a of ['fill', 'stroke']) { const c = e.getAttribute(a); if (c && !['none', '#fff', '#9f1d1d', '#1e3a8a', '#0a1628', '#7f8da0', '#b6c0cd'].includes(c)) out.push(`${ids[i]}: ${a} ${c}`); }
    const px = svg.getScreenCTM().a, low = Math.min(...[...svg.querySelectorAll('circle + text')].map(t => Number(t.getAttribute('font-size')) * px * 0.75)); if (low < 4) out.push(`${ids[i]}: labels of ${low.toFixed(1)} pt`);
    return out; }), ids);
  same(bad, [], 'courts'); same(await sheet.locator('main svg').count(), ids.length, 'pictures'); await ctx.close();
});
const walk = (id, n) => ({ ...own(id, `Play in ${n}`, 'basketball_half'), notes: 'Slowly first. Then at full speed.', phases: Array.from({ length: n }, (_, i) => ({ objects: i ? [] : [{ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[400, 200], [450, 320]] }], tokens: [{ team: 'blue', label: '1', pct: [0.35 + i * 0.08, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.3] }, { team: 'ball', label: '', pct: [0.37 + i * 0.08, 0.5] }] })) });
test('a play in two steps shows both, a longer one is one picture with every way', async () => {
  const { ctx, sheet } = await printed({ id: 4, ts: 4, name: 'Steps', plays: [{ tacticId: 21, duration: 5 }, { tacticId: 22, duration: 5 }] }, { storage: { courtdraw_tactics_guest: JSON.stringify([walk(21, 2), walk(22, 4)]) } });
  const got = await sheet.evaluate(() => [...document.querySelectorAll('main li')].map(li => [li.querySelectorAll('svg').length, [...li.querySelectorAll('figcaption')].map(f => f.textContent), li.querySelectorAll('[marker-end]').length, li.querySelector('.say p').textContent]));
  same(got, [[2, ['1', '2'], 1, 'Slowly first. Then at full speed.'], [1, [], 3, 'Slowly first. Then at full speed.']], 'steps'); await onPaper(sheet); await ctx.close();
});
test('what a coach typed stays text, and a play that is gone keeps its line', async () => {
  const { ctx, sheet } = await printed({ id: 5, ts: 5, name: '<img src=x onerror=alert(1)>', plays: [{ kind: 'own', name: '<b>Bold</b>', duration: 5, note: '<script>1</script>' }, { tacticId: 999, duration: 5 }] });
  same(await sheet.locator('main img, main b b, main script').count(), 0, 'made into a page'); const text = await sheet.locator('main').innerText(); for (const t of ['<img src=x onerror=alert(1)>', '<b>Bold</b>', '<script>1</script>', '(deleted play)']) assert(text.includes(t), `${t}: ${text}`); await ctx.close();
});
test('without Pro it prints the same page, with one small line of ours; with Pro there is none', async () => {
  for (const plan of [null, 'isPro', 'isClub']) { const { ctx, page } = await open('computer', { sessions: [TENNIS], plan }); await page.waitForFunction(() => window.sessionBuilder || withSessionScript(() => {}) || true); await page.waitForFunction(() => window.printSession);
    const [sheet] = await Promise.all([ctx.waitForEvent('page'), page.evaluate(s => exportSessionPDF(s), TENNIS)]); await sheet.locator('main li').first().waitFor(); same([await sheet.locator('main li').count(), await sheet.locator('footer').count()], [6, plan ? 0 : 1], `${plan}`); await onPaper(sheet); const high = await sheet.evaluate(() => document.querySelector('main').getBoundingClientRect().height) / MM; assert(high <= 255, `${high} mm`); await ctx.close(); }
});
for (const size of ['smallest phone', 'iPhone', 'iPad', 'Duo']) test(`the page before printing fits the screen: ${size}`, async () => {
  const { ctx, sheet } = await printed(VOLLEYBALL, { size }); const got = await sheet.evaluate(() => ({ wide: document.documentElement.scrollWidth, screen: innerWidth, low: Math.min(...[...document.querySelectorAll('.bar button, .bar input')].map(b => b.offsetHeight)), out: [...document.querySelectorAll('svg, h2, .say p, .bar *')].filter(e => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth + 1; }).length }));
  assert(got.wide <= got.screen && !got.out && got.low >= 44, JSON.stringify(got)); await ctx.close();
});
test('a browser that stops the window gets an answer', async () => {
  const { ctx, page } = await open('computer', { sessions: [TENNIS] }); await list(page); await page.waitForFunction(() => window.printSession); await page.evaluate(() => { window.open = () => null; }); await press(page, '[title="Print or PDF"]');
  await page.waitForFunction(() => /Allow pop-ups/.test(document.querySelector('#toast')?.textContent)); await ctx.close();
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
      const wrong = await attempt(t, engine, browser);
      if (wrong) { console.log(`  ✗ [${engine}] ${t.name}\n      ${wrong}`); failed++; } else { console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
