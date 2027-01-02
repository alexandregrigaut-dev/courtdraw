// One position for every player, the same on every screen and in every copy.
//
// A drawing that ends on a player ends on that player on an upright phone, in
// the picture, through a link, after saving, and after turning the phone. Boards
// from before this rule had their red players turned over on an upright screen:
// they still open the way their owner saw them.
//
// The real pages in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/one-position.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
process.env.PUBLIC_URL = 'https://courtdraw.app';
const { handler: sharePage } = require(path.join(ROOT, 'netlify/functions/share-page.js'));
// /app and /s are what netlify.toml makes of them.
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/s') {
    const page = await sharePage({ httpMethod: 'GET', queryStringParameters: Object.fromEntries(u.searchParams) });
    r.writeHead(page.statusCode, page.headers); return r.end(page.body);
  }
  const f = path.join(ROOT, u.pathname === '/app' ? 'courtdraw-app.html' : decodeURIComponent(u.pathname));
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
const answer = choice => JSON.stringify({ v: 1, choice, at: new Date().toISOString() });
const KNOWN = { cd_welcomed: '1', courtdraw_free_court: 'futsal', pwa_banner_dismissed: '1' };
const PHONE = [390, 760], COMPUTER = [1280, 760];

let browser;
// `share` is what the phone's share sheet does: 'sent', 'none' (there is no
// share sheet) or the name of the error it ends with. `clipboard` likewise.
async function open(size, address = '/app', { storage = KNOWN, share = 'sent', clipboard = 'copied', ready = true } = {}) {
  const phone = Math.min(...size) < 600;
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(({ storage, share, clipboard }) => {
    for (const [k, v] of Object.entries(storage)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
    window.shared = []; window.copied = []; window.inTap = [];
    const fail = name => Promise.reject(new DOMException('', name));
    Object.defineProperty(navigator, 'share', { configurable: true, value: share === 'none' ? undefined : (d) => {
      window.inTap.push(window.tapping === true); window.shared.push(d); return share === 'sent' ? Promise.resolve() : fail(share); } });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard === 'none' ? undefined
      : { writeText: (t) => { window.copied.push(t); return clipboard === 'copied' ? Promise.resolve() : fail(clipboard); } } });
  }, { storage: { courtdraw_privacy_choice: answer('no'), ...storage }, share, clipboard });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  const page = await ctx.newPage();
  await page.goto(BASE + address);
  if (ready) await appReady(page);
  return { ctx, page };
}
async function appReady(page) {
  page.setDefaultTimeout(8000);
  await page.waitForFunction(() => window._showPtChrome && (document.querySelector('.player-token') || state.courtId === 'whiteboard'));
  await page.waitForTimeout(300);
}
const plan = (page, p) => page.evaluate((p) => __updatePro(p !== 'free', p === 'club'), p);
// The button is pressed by a script, because the bars may be hidden; tapping is
// true only while the press lasts, which is as long as Safari allows a share.
async function tapShare(page) {
  await page.evaluate(() => { window.tapping = true; document.getElementById('btn-share').click(); window.tapping = false; });
  await page.waitForTimeout(150);
}

// ── What is on the screen ────────────────────────────────────────────────────
// How far the end of the last drawing is from the middle of a player, in board
// units (1000 x 600), measured on the screen.
const offBy = (page, idx) => page.evaluate((idx) => {
  const p = state.objects.at(-1).points.at(-1), r = canvas.getBoundingClientRect(), up = state.portraitRotated;
  const x = up ? r.right - p[1] / 600 * r.width : r.left + p[0] / 1000 * r.width, y = up ? r.top + p[0] / 1000 * r.height : r.top + p[1] / 600 * r.height;
  const b = document.querySelector(`.player-token[data-idx="${idx}"]`).getBoundingClientRect();
  return Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y) / (up ? r.height : r.width) * 1000;
}, idx);
// Where a player stands on the court as the screen shows it, 0 to 1.
const seenAt = (page, idx) => page.evaluate((idx) => {
  const r = canvas.getBoundingClientRect(), up = state.portraitRotated, b = document.querySelector(`.player-token[data-idx="${idx}"]`).getBoundingClientRect();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  return (up ? [(y - r.top) / r.height, (r.right - x) / r.width] : [(x - r.left) / r.width, (y - r.top) / r.height]).map(v => Math.round(v * 100) / 100);
}, idx);
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;
const firstRed = page => page.evaluate(() => state.tokenPositions.findIndex(t => t.team === 'red'));

// Drags a red player across, then draws an arrow that ends on it, both with a
// real pointer.
async function dragAndDraw(page) {
  await page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open')); setTool('select'); });
  await page.addStyleTag({ content: '#app-header,#toolbar,#phase-bar,#mc-card,.toast{visibility:hidden!important;pointer-events:none!important}' });
  const idx = await firstRed(page), c = await page.locator('#drawing-canvas').boundingBox();
  // Everyone else out of the way.
  await page.evaluate((idx) => { state.tokenPositions.forEach((t, i) => { if (i !== idx) t.pct = [0.05, 0.05]; }); state.tokenPositions[idx].pct = [0.75, 0.4]; repositionTokens(); }, idx);
  const b = await page.locator(`.player-token[data-idx="${idx}"]`).boundingBox();
  const to = [c.x + c.width * 0.3, c.y + c.height * 0.62];
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 4 }); await page.mouse.move(...to, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(250);
  await page.evaluate(() => { document.getElementById('token-layer').style.pointerEvents = 'none'; document.querySelectorAll('.player-token').forEach(e => { e.style.pointerEvents = 'none'; }); setTool('arrow'); });
  await page.mouse.move(c.x + c.width * 0.7, c.y + c.height * 0.3); await page.mouse.down();
  await page.mouse.move(c.x + c.width * 0.5, c.y + c.height * 0.45, { steps: 4 }); await page.mouse.move(...to, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(150);
  const off = await offBy(page, idx);
  assert(off < 12, `right after drawing, the arrow ends ${off.toFixed(0)} from the player`);
  return idx;
}
// The middle of the only red disc in a picture, 0 to 1 of the board.
const redIn = (page, shot) => page.evaluate(async (shot) => {
  const img = new Image(); img.src = shot; await img.decode();
  const c = document.createElement('canvas'); c.width = 1200; c.height = Math.round(img.height * 1200 / img.width);
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, 1200, Math.min(720, c.height)).data; let n = 0, sx = 0, sy = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 1) < 6 && Math.abs(d[i + 1] - 254) < 6 && Math.abs(d[i + 2] - 1) < 6) { n++; sx += (i / 4) % 1200; sy += Math.floor(i / 4 / 1200); }
  return n > 50 ? [sx / n / 1200, sy / n / 720] : null;
}, shot);
const endOfArrow = page => page.evaluate(() => { const p = state.objects.at(-1).points.at(-1); return [p[0] / 1000, p[1] / 600]; });
async function shareLink(page) {
  await page.evaluate(() => { window.copied.length = 0; __updatePro(true, false); document.getElementById('btn-share').click(); });
  await page.waitForFunction(() => window.copied.length, null, { timeout: 4000 });
  return new URL(await page.evaluate(() => window.copied[0]));
}
const COPIES = { share: 'none' };

test('an arrow that ends on a red player ends there on the phone, in the picture and after turning it', async () => {
  const { ctx, page } = await open(PHONE, '/app', COPIES);
  const idx = await dragAndDraw(page), end = await endOfArrow(page);
  // Pure green for the red team, so that nothing else in the picture has it.
  await page.evaluate((idx) => { state.tokenPositions.forEach((t, i) => { if (i !== idx) t.pct = [-1, -1]; }); state.teamColorB = '#01fe01'; window.pictures = []; const real = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (...a) { window.pictures.push(this.toDataURL()); return real.apply(this, a); }; exportPNG(); }, idx);
  await page.waitForFunction(() => window.pictures.length, null, { timeout: 6000 });
  const red = await redIn(page, await page.evaluate(() => window.pictures[0]));
  assert(red, 'no red player in the picture');
  assert(near(red, end), `in the picture the player stands at ${red.map(v => v.toFixed(2))}, the arrow ends at ${end.map(v => v.toFixed(2))}`);
  await page.setViewportSize({ width: 760, height: 390 }); await page.waitForTimeout(500);
  let off = await offBy(page, idx); assert(off < 12, `held sideways: ${off.toFixed(0)}`);
  await page.setViewportSize({ width: 390, height: 760 }); await page.waitForTimeout(500);
  off = await offBy(page, idx); assert(off < 12, `upright again: ${off.toFixed(0)}`);
  await ctx.close();
});

test('and through a link, on the page of the link and in the app, on a computer and on a phone', async () => {
  const { ctx, page } = await open(PHONE, '/app', COPIES);
  const idx = await dragAndDraw(page), end = await endOfArrow(page), url = await shareLink(page);
  await ctx.close();
  for (const size of [COMPUTER, PHONE]) {
    const s = await open(size, url.pathname + url.search, { ready: false });
    const at = await s.page.evaluate(() => { const c = [...document.querySelectorAll('.board svg circle')].filter(c => (c.getAttribute('fill') || '').toLowerCase() === '#dc2626'); return c.map(c => [c.cx.baseVal.value / 1000, c.cy.baseVal.value / 600]); });
    assert(at.some(p => near(p, end)), `${size}: the page of the link has red players at ${JSON.stringify(at)}, the arrow ends at ${end}`);
    await s.page.click('a.cta'); await appReady(s.page);
    const off = await offBy(s.page, idx); assert(off < 12, `${size}: in the app ${off.toFixed(0)}`);
    await s.ctx.close();
  }
});

test('and after saving, reloading and opening it again', async () => {
  const { ctx, page } = await open(PHONE, '/app', COPIES);
  const idx = await dragAndDraw(page);
  await page.evaluate(() => { document.getElementById('tactic-name-input').value = 'mine'; saveTactic(); });
  await page.reload(); await appReady(page); await page.waitForTimeout(1600);   // the drawing comes back by itself
  let off = await offBy(page, idx); assert(off < 12, `the drawing that came back: ${off.toFixed(0)}`);
  await page.evaluate(() => loadTactic(0)); await page.waitForTimeout(700);
  off = await offBy(page, idx); assert(off < 12, `the saved play: ${off.toFixed(0)}`);
  await ctx.close();
});

// ── Boards from before ───────────────────────────────────────────────────────
const OLD = { id: 'old-1', ts: 1, name: 'old', courtId: 'futsal', currentPhase: 0,
  objects: [{ type: 'arrow', color: '#ffffff', lineWidth: 3, points: [[300, 200], [700, 150]] }],
  tokens: [{ team: 'blue', label: 'A', pct: [0.3, 0.2] }, { team: 'red', label: 'B', pct: [0.7, 0.25] }, { team: 'ball', label: '', pct: [0.5, 0.1] }] };
OLD.phases = [{ objects: OLD.objects, tokens: OLD.tokens }, { objects: [], tokens: [{ team: 'red', label: 'B', pct: [0.6, 0.1] }] }];
const link = b => '/app#s=' + encodeURIComponent(Buffer.from(encodeURIComponent(JSON.stringify(b))).toString('base64'));
const WAYS = {
  'a saved play': { how: p => p.evaluate(() => loadTactic(0)) },
  'a play in a session': { how: p => p.evaluate(() => { _presentSession = { name: 's', plays: [{ tacticId: 'old-1', duration: 5 }] }; _presentPlayIdx = 0; _loadSessionPlay(0); }) },
  'a play of the club': { how: (p, b) => p.evaluate((b) => loadClubTactic({ ...b, _clubShared: true }), b) },
  'a play of the club in the community window': { how: (p, b) => p.evaluate((b) => { window._commCurrentSlice = [{ ...b, _source: 'club' }]; handleCommPlayClick(0); }, b) },
  'a kept drawing': { storage: b => ({ courtdraw_board_draft: JSON.stringify({ ...b, v: 1, ts: Date.now() }) }), how: p => p.waitForTimeout(1500) },
  'a link': { address: link },
};
for (const [name, way] of Object.entries(WAYS)) test(`from before: ${name} opens the way its owner saw it`, async () => {
  for (const [size, marked, want] of [[PHONE, false, 0.75], [COMPUTER, false, 0.25], [[844, 390], false, 0.25], [PHONE, true, 0.25]]) {
    const b = { ...OLD, ...(marked ? { positions: 2 } : {}) }, stored = JSON.stringify([b]);
    const { ctx, page } = await open(size, way.address ? way.address(b) : '/app', { storage: { ...KNOWN, courtdraw_tactics_guest: stored, ...(way.storage ? way.storage(b) : {}) } });
    let writes = 0; await page.exposeFunction('wrote', () => { writes++; });
    await page.evaluate(() => { window.__savePlayToFirestore = () => window.wrote(); });
    if (way.how) await way.how(page, b);
    await page.waitForTimeout(700);
    const what = `${size}${marked ? ', a new one' : ''}`;
    assert(near(await seenAt(page, 1), [0.7, want]), `${what}: red at ${await seenAt(page, 1)}, not at 0.7,${want}`);
    assert(near(await seenAt(page, 0), [0.3, 0.2]), `${what}: blue at ${await seenAt(page, 0)}`);
    assert(near(await seenAt(page, 2), [0.5, 0.1]), `${what}: ball at ${await seenAt(page, 2)}`);
    const second = await page.evaluate(() => state.phases[1].tokens[0].pct[1]);
    assert(Math.abs(second - (want === 0.75 ? 0.9 : 0.1)) < 0.001, `${what}: in phase 2 red at ${second}`);
    // Turned once: turning the phone or changing phase leaves it where it is.
    await page.setViewportSize({ width: size[1], height: size[0] }); await page.waitForTimeout(500);
    assert(near(await seenAt(page, 1), [0.7, want]), `${what}: after turning the screen, red at ${await seenAt(page, 1)}`);
    // Opening is not a change: nothing is written.
    assert(await page.evaluate(() => localStorage.getItem('courtdraw_tactics_guest')) === stored, `${what}: the stored play was changed`);
    assert(!writes, `${what}: written to the account`);
    await ctx.close();
  }
});

test('an old play that is opened, saved again and shared does not turn a second time', async () => {
  const { ctx, page } = await open(PHONE, '/app', { ...COPIES, storage: { ...KNOWN, courtdraw_tactics_guest: JSON.stringify([{ ...OLD, phases: undefined }]) } });
  await page.evaluate(() => loadTactic(0)); await page.waitForTimeout(700);
  await page.evaluate(() => { document.getElementById('tactic-name-input').value = 'again'; saveTactic(); loadTactic(1); }); await page.waitForTimeout(700);
  assert(near(await seenAt(page, 1), [0.7, 0.75]), `saved again: red at ${await seenAt(page, 1)}`);
  await page.evaluate(() => loadTactic(0)); await page.waitForTimeout(700);
  assert(near(await seenAt(page, 1), [0.7, 0.75]), `the first one, opened a second time: red at ${await seenAt(page, 1)}`);
  const url = await shareLink(page); await ctx.close();
  for (const size of [PHONE, COMPUTER]) {
    const s = await open(size, url.pathname + url.search, { ready: false }); await s.page.click('a.cta'); await appReady(s.page);
    assert(near(await seenAt(s.page, 1), [0.7, 0.75]), `${size}: through a link red at ${await seenAt(s.page, 1)}`);
    await s.ctx.close();
  }
});

test('from before: the PDF of a session shows a play the way the screen does', async () => {
  for (const [size, y] of [[PHONE, 0.75], [COMPUTER, 0.25]]) {
    const { ctx, page } = await open(size, '/app', { storage: { ...KNOWN, courtdraw_tactics_guest: JSON.stringify([{ ...OLD, objects: [], phases: undefined }]) } });
    await page.evaluate(() => withSessionScript(() => {})); await page.waitForFunction(() => window.printSession);
    const red = await page.evaluate(() => { _presentSession = { name: 's', plays: [{ tacticId: 'old-1', duration: 5 }] };
      window.open = () => { window.sheet = document.body.appendChild(document.createElement('iframe')).contentWindow; return sheet; }; exportSessionPDF();
      const full = sheet.document.querySelector('svg circle[fill="#9f1d1d"]'); return full && [full.getAttribute('cx') / 1000, full.getAttribute('cy') / 600]; });
    assert(red && near(red, [0.7, y]), `${size}: red at ${red}, not at 0.7,${y}`);
    await ctx.close();
  }
});

test('plays of the library, formations and line-ups never turn', async () => {
  const at = {};
  for (const size of [PHONE, COMPUTER]) {
    const { ctx, page } = await open(size); at[size] = [];
    await page.evaluate((b) => loadCommunityPlay({ ...b, _source: 'published' }), OLD); await page.waitForTimeout(500);
    assert(near(await seenAt(page, 1), [0.7, 0.25]), `${size}: a play of the library has red at ${await seenAt(page, 1)}`);
    await page.evaluate(() => { state.isPro = true; switchCourt('football_full'); }); await page.waitForTimeout(700);
    const idx = await firstRed(page);
    at[size].push(await seenAt(page, idx + 1));
    await page.evaluate(() => { openFormationsPanel(); document.querySelectorAll('#formations-panel .fp-chip')[1].click(); }); await page.waitForTimeout(500);
    at[size].push(await seenAt(page, idx + 1));
    await ctx.close();
  }
  for (const i of [0, 1]) assert(near(at[PHONE][i], at[COMPUTER][i]), `${['line-up', 'formation'][i]}: ${at[PHONE][i]} on a phone, ${at[COMPUTER][i]} on a computer`);
});

test('a play shared with the club keeps its mark on the server', async () => {
  const f = fs.readFileSync(path.join(ROOT, 'netlify/functions/save-club-tactic.js'), 'utf8'), g = fs.readFileSync(path.join(ROOT, 'netlify/functions/get-club-tactics.js'), 'utf8');
  const { save, list } = clubServer(f, g);
  const { ctx, page } = await open(PHONE); await dragAndDraw(page);
  await page.evaluate(() => { document.getElementById('tactic-name-input').value = 'mine'; saveTactic(); });
  const mine = await page.evaluate(() => state.savedTactics[0]); await ctx.close();
  await save(mine); await save(OLD);
  const [a, b] = await list();
  assert(a.positions === 2, `a new play came back with ${a.positions}`);
  assert(b.positions !== 2, `an old play came back with ${b.positions}`);
});
// Both functions with a database of this test's own.
function clubServer(saveSrc, listSrc) {
  const docs = [];
  const snap = data => ({ exists: true, data: () => data });
  const tactics = { doc: () => ({ id: String(docs.length), set: async (d) => { docs.push(d); } }), orderBy() { return this; }, limit() { return this; },
    get: async () => ({ docs: docs.map((d, i) => ({ id: String(i), data: () => d })), empty: !docs.length }) };
  const db = { collection: name => ({ doc: () => ({ get: async () => snap(name === 'users' ? { plan: 'club', clubId: 'c1', clubRole: 'owner', username: 'coach' } : { ownerUid: 'u1', members: ['u1'] }), collection: () => tactics }) }), getAll: async () => [] };
  const admin = { apps: [1], auth: () => ({ verifyIdToken: async () => ({ uid: 'u1' }) }), firestore: Object.assign(() => db, { FieldValue: { serverTimestamp: () => 0 } }) };
  const load = src => { const m = { exports: {} }; new Function('require', 'module', 'exports', 'process', src)((id) => (id === 'firebase-admin' ? admin : require(id.startsWith('./') ? path.join(ROOT, 'netlify/functions', id) : id)), m, m.exports, { env: {} }); return m.exports.handler; };
  const call = async (h, method, body) => { const r = await h({ httpMethod: method, headers: { authorization: 'Bearer t', Authorization: 'Bearer t' }, body: body && JSON.stringify(body) }); assert(r.statusCode === 200, `${r.statusCode}: ${r.body}`); return JSON.parse(r.body); };
  return { save: b => call(load(saveSrc), 'POST', b), list: async () => { const r = await call(load(listSrc), 'GET'); return r.tactics || r; } };
}

let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const engine of ['chromium', 'webkit']) {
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
