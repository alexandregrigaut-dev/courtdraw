// A play with several phases: playing it, the clip and the print.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/moving-plays.mjs [part of a test name]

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
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, ({ '/app': 'courtdraw-app.html', '/community': 'community.html' })[u.pathname] || decodeURIComponent(u.pathname));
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

let browser;
const SIZES = { phone: { width: 390, height: 760 }, 'small phone': { width: 360, height: 640 }, 'phone sideways': { width: 760, height: 390 }, tablet: { width: 768, height: 1024 }, computer: { width: 1280, height: 760 } };
const STORED = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', courtdraw_free_court: 'football_full' };
const PEN = { type: 'arrow', color: '#ef4444', lineWidth: 3, x1: 100, y1: 100, x2: 400, y2: 100 };
async function open(size, { plan = 'pro', court = 'football_full', phases = 0, storage = {}, ...how } = {}) {
  const phone = size !== 'computer', ctx = await browser.newContext({ viewport: SIZES[size], screen: SIZES[size], hasTouch: phone, isMobile: phone, serviceWorkers: 'block', ...how });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { ...STORED, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(`${BASE}/app?court=${court}`);
  await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInWithGoogleInline);
  await page.waitForTimeout(400);
  await page.evaluate(p => { window.said = []; const t = showToast; showToast = (m, ...x) => { said.push(m); t(m, ...x); }; __updatePro(p !== 'free', p === 'club', p === 'club' ? 'c1' : null, p === 'club' ? 'TC Example' : '', p === 'club', ''); }, plan);
  // Player A goes from the left to the right, one step for every phase; every phase has a line of its own.
  if (phases) await page.evaluate(([n, pen]) => {
    const phase = i => ({ objects: [{ ...pen, y1: 100 + i * 40, y2: 100 + i * 40 }], tokens: [
      { team: 'blue', label: 'A', pct: [.2 + .6 * i / (n - 1), .5] }, { team: 'red', label: 'X', pct: [.5, .2] }, { team: 'ball', label: '', pct: [.2 + .6 * i / (n - 1), .6] }] });
    state.phases = Array.from({ length: n }, (_, i) => phase(i)); state.currentPhase = 0;
    state.objects = structuredClone(state.phases[0].objects); state.tokenPositions = structuredClone(state.phases[0].tokens);
    redrawAll(); renderTokensFromState(); updatePhaseUI();
  }, [phases, PEN]);
  return { ctx, page };
}

// Where a player is on the board now, from 0 to 1, whichever way up the screen is.
const seen = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.player-token')].map(e => [e.textContent.trim() || 'ball',
  { x: (parseFloat(e.style.left) - (parseFloat(canvas.style.left) || 0)) / canvasW, y: (parseFloat(e.style.top) - (parseFloat(canvas.style.top) || 0)) / canvasH, see: +getComputedStyle(e).opacity }])));
const kept = page => page.evaluate(() => { saveCurrentPhase(); return state.phases.map(p => p.tokens[0].pct[0].toFixed(3)).join(' '); });
// The time stands still, and goes on only with runFor: a slow computer sees the same.
const still = async page => { await page.clock.install({ time: 0 }); await page.clock.pauseAt(60000); };
const near = (a, b, d = .02) => Math.abs(a - b) <= d;
const held = page => page.evaluate(() => [state.currentPhase, document.getElementById('btn-play-anim').classList.contains('playing')].join());

for (const size of ['computer', 'phone']) test(`${size}: the players and the ball glide to their next place, and the lines wait for them`, async () => {
  const { ctx, page } = await open(size, { phases: 2 }); await still(page); const asked = await kept(page);
  await page.evaluate(() => toggleAnimation());
  const line = () => page.evaluate(() => state.objects[0].y1);
  await page.clock.runFor(400); let now = await seen(page); assert(near(now.A.x, .2), `it left at once: ${now.A.x}`);
  await page.clock.runFor(420); now = await seen(page); const slow = now.A.x - .2; assert(slow > 0 && slow < .1, `no soft start: ${slow}`);
  await page.clock.runFor(480); now = await seen(page);
  assert(near(now.A.x, .5) && near(now.ball.x, .5) && near(now.A.y, .5) && near(now.X.x, .5), `half-way: ${JSON.stringify(now)}`); assert(await line() === 100, 'the next line came before the players');
  await page.clock.runFor(800); now = await seen(page); assert(near(now.A.x, .8, .001), `not there: ${now.A.x}`);
  assert(await line() === 140, 'the next line did not come'); assert(await held(page) === '1,false', await held(page));
  assert(await kept(page) === asked, `the play changed: ${await kept(page)}`); assert(!page.wrong.length, page.wrong.join());
  await ctx.close();
});

test('five phases, one after the other, and over again with Loop', async () => {
  const { ctx, page } = await open('computer', { phases: 5 }); await still(page); const asked = await kept(page);
  await page.evaluate(() => { toggleLoop(); toggleAnimation(); });
  for (let i = 0; i < 5; i++) { await page.clock.runFor(100); assert(await held(page) === `${i},true`, `${i}: ${await held(page)}`); assert(near((await seen(page)).A.x, .2 + .15 * i, .001), `phase ${i}`); await page.clock.runFor(1900); }
  await page.clock.runFor(100); assert(await held(page) === '0,true', `Loop: ${await held(page)}`); assert(near((await seen(page)).A.x, .2, .001), 'Loop starts elsewhere');
  assert(await kept(page) === asked, 'the play changed'); await ctx.close();
});

for (const [what, stop] of Object.entries({
  'the Stop button': page => page.evaluate(() => toggleAnimation()),
  'a finger on a player': async page => { const b = await page.locator('.player-token').nth(1).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.up(); await page.evaluate(() => document.activeElement.blur()); },
  'drawing': async page => { const b = await page.locator('#drawing-canvas').boundingBox(); await page.mouse.move(b.x + b.width * .3, b.y + b.height * .8); await page.mouse.down(); await page.mouse.move(b.x + b.width * .4, b.y + b.height * .85, { steps: 3 }); await page.mouse.up(); },
  'undo': page => page.evaluate(() => { const b = boardNow(); state.objects.push({ ...state.objects[0], y1: 300 }); remember(b); toggleAnimation(); }).then(() => page.clock.runFor(1300)).then(() => page.evaluate(() => undo())),
  'saving': page => page.evaluate(() => saveTactic()),
  'the next phase': page => page.evaluate(() => { document.querySelectorAll('.phase-dot')[0].click(); }),
})) test(`stopped half-way by ${what}: a real phase, and nothing half-way is kept`, async () => {
  const { ctx, page } = await open('computer', { phases: 3 }); await still(page); const asked = await kept(page);
  await page.evaluate(() => toggleAnimation()); await page.clock.runFor(1300); assert(near((await seen(page)).A.x, .35), 'not half-way');
  await stop(page); await page.clock.runFor(50);
  assert(await held(page) === '0,false', await held(page)); assert(near((await seen(page)).A.x, .2, .001), `A stays between two phases: ${(await seen(page)).A.x}`);
  await page.clock.runFor(3000); assert(await held(page) === '0,false', 'it goes on by itself');
  assert(await kept(page) === asked, `the play changed: ${await kept(page)}`);
  if (what === 'saving') { const s = await page.evaluate(() => state.savedTactics[0]); assert(s.phases.map(p => p.tokens[0].pct[0].toFixed(3)).join(' ') === asked && s.tokens[0].pct[0] === .2, 'saved half-way'); }
  assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});

test('who joins fades in, who leaves fades out, and a new name is the same player', async () => {
  const { ctx, page } = await open('computer', { phases: 2 }); await still(page);
  await page.evaluate(() => { const [a, b] = state.phases; a.tokens.push({ team: 'red', label: 'OUT', pct: [.1, .1] }, { team: 'blue', label: 'B', pct: [.3, .9] });
    b.tokens = [{ team: 'blue', label: 'NEW', pct: [.9, .9] }, { team: 'blue', label: 'C', pct: [.5, .9] }, { team: 'blue', label: 'A', pct: [.8, .5] }, { team: 'red', label: 'X', pct: [.5, .2] }, b.tokens[2]];
    state.tokenPositions = structuredClone(a.tokens); renderTokensFromState(); toggleAnimation(); });
  await page.clock.runFor(1300); const now = await seen(page);
  assert(near(now.A.x, .5) && near(now.A.y, .5), `A was taken for somebody else: ${JSON.stringify(now.A)}`);
  assert(near(now.OUT.see, .5, .06) && near(now.OUT.x, .1), `leaving: ${JSON.stringify(now.OUT)}`);
  assert(near(now.B.x, .6) && now.B.see === 1, `B becomes the first new name: ${JSON.stringify(now.B)}`);
  assert(now.C && near(now.C.see, .5, .06) && near(now.C.x, .5), `joining: ${JSON.stringify(now.C)}`);
  await page.clock.runFor(1000); assert(Object.keys(await seen(page)).sort().join() === 'A,C,NEW,X,ball', Object.keys(await seen(page)).join());
  await ctx.close();
});

test('with less motion asked for, the players jump', async () => {
  const { ctx, page } = await open('computer', { phases: 2, reducedMotion: 'reduce' }); await still(page); await page.evaluate(() => toggleAnimation());
  await page.clock.runFor(1300); assert(near((await seen(page)).A.x, .2, .001), 'they glide'); await page.clock.runFor(800); assert(near((await seen(page)).A.x, .8, .001), 'they stay');
  await ctx.close();
});

test('presentation mode plays the same way', async () => {
  const { ctx, page } = await open('computer', { phases: 2, plan: 'club' }); await page.evaluate(() => enterPresentation()); await page.waitForTimeout(300); await still(page);
  await page.evaluate(() => document.getElementById('pres-play-btn').click()); assert(/Stop/.test(await page.textContent('#pres-play-btn')), 'the button does not say Stop');
  await page.clock.runFor(1300); assert(near((await seen(page)).A.x, .5), 'no motion'); await page.clock.runFor(1000);
  assert(/Play/.test(await page.textContent('#pres-play-btn')), 'the button stays on Stop'); await ctx.close();
});

// The finished clip is played again, and the middle of the blue player looked up in its pictures.
test('the clip has real motion', async () => {
  const { ctx, page } = await open('computer', { phases: 2 });
  const got = await page.evaluate(async () => {
    setAnimSpeed(1000); let done; const file = new Promise(r => { done = r; }); const make = URL.createObjectURL; URL.createObjectURL = b => { if (/^video/.test(b.type)) done(b); return make.call(URL, b); };
    let courts = 0; const load = Object.getOwnPropertyDescriptor(Image.prototype, 'src').set; Object.defineProperty(Image.prototype, 'src', { set(v) { courts++; load.call(this, v); }, configurable: true });
    HTMLAnchorElement.prototype.click = () => {}; exportClip(); const clip = await file, v = document.createElement('video'); v.muted = true; v.src = make.call(URL, clip);
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), places = []; c.width = 600; c.height = 360;
    await new Promise(r => { v.onended = r; const look = () => { x.drawImage(v, 0, 0, 600, 360); const d = x.getImageData(0, 180, 600, 1).data; let sum = 0, n = 0; for (let i = 0; i < 600; i++) if (d[i * 4 + 2] > 200 && d[i * 4] < 140) { sum += i; n++; } if (n) places.push(sum / n / 600); v.requestVideoFrameCallback(look); }; v.requestVideoFrameCallback(look); v.play(); });
    return { places, courts, type: clip.type, seconds: v.currentTime };
  });
  const between = new Set(got.places.filter(p => p > .22 && p < .78).map(p => p.toFixed(2)));
  assert(between.size >= 8, `${between.size} places between the two phases: ${got.places.map(p => p.toFixed(2))}`);
  assert(near(got.places[0], .2, .03) && near(got.places.at(-1), .8, .03), `from ${got.places[0]} to ${got.places.at(-1)}`);
  assert(got.courts <= 3, `${got.courts} pictures loaded`); assert(got.seconds > 1.7 && got.seconds < 3.5, `${got.seconds} s`);
  assert(await held(page) === '0,false', 'the board moved'); await ctx.close();
}, 'chromium');

for (const files of [true, false]) test(`on a phone the finished clip ${files ? 'goes to the share sheet' : 'is saved when files cannot be shared'}`, async () => {
  const { ctx, page } = await open('phone', { phases: 2 });
  const got = await page.evaluate(async files => {
    setAnimSpeed(1000); window.sent = []; window.saved = []; navigator.canShare = d => files && !!d.files; navigator.share = async d => { sent.push(d.files?.map(f => `${f.name} ${f.type}`).join()); };
    HTMLAnchorElement.prototype.click = function () { saved.push(this.download); };
    window.MediaRecorder = class { static isTypeSupported() { return true; } start() {} stop() { this.ondataavailable({ data: new Blob(['x']) }); this.onstop(); } }; HTMLCanvasElement.prototype.captureStream = () => ({});
    await exportClip(); await new Promise(r => setTimeout(r, 200)); const b = document.getElementById('export-share-btn'), up = b.getBoundingClientRect().height > 0; const says = b.parentElement.textContent; if (up) b.click(); return { up, says, sent, saved };
  }, files);
  if (files) assert(got.up && /clip/i.test(got.says) && got.sent.join() === 'courtdraw-play.mp4 video/mp4' && !got.saved.length, JSON.stringify(got));
  else assert(!got.up && got.saved.join() === 'courtdraw-play.mp4', JSON.stringify(got));
  await ctx.close();
});

for (const [what, stop] of Object.entries({ 'never ends': '', 'is empty': 'this.onstop();' })) test(`a recording that ${what} is said, and gives no file`, async () => {
  const { ctx, page } = await open('computer', { phases: 2 });
  await page.evaluate(stop => { setAnimSpeed(1000); window.saved = []; HTMLAnchorElement.prototype.click = function () { saved.push(this.download); };
    window.MediaRecorder = class { static isTypeSupported() { return true; } start() {} }; MediaRecorder.prototype.stop = new Function(stop); HTMLCanvasElement.prototype.captureStream = () => ({}); exportClip(); }, stop);
  await page.waitForFunction(() => said.some(m => /Clip export failed/.test(m)), null, { timeout: 12000 }); assert(!await page.evaluate(() => saved.length), 'an empty file'); await ctx.close();
});

// ── The print ────────────────────────────────────────────────────────────────
async function print(page, ask = () => exportPDF()) {
  const [sheet] = await Promise.all([page.context().waitForEvent('page'), page.evaluate(ask)]);
  await sheet.waitForFunction(() => document.images.length && [...document.images].every(i => i.complete && i.naturalWidth)); return sheet;
}
test('the print is the same from a phone, a tablet and a computer, and so is the picture', async () => {
  const all = {};
  for (const size of ['computer', 'phone', 'phone sideways', 'tablet']) {
    const { ctx, page } = await open(size); await page.evaluate(() => { state.objects.push({ type: 'text', color: '#ffffff', lineWidth: 3, fontSize: 28, nx: 300, ny: 200, text: 'Press' }); });
    const png = await page.evaluate(() => new Promise(r => { HTMLAnchorElement.prototype.click = () => {}; HTMLCanvasElement.prototype.toBlob = function () { r(this.toDataURL()); }; exportPNG(); }));
    const pdf = await (await print(page)).evaluate(() => document.images[0].src); for (const [k, v] of Object.entries({ png, pdf })) (all[k] ??= {})[size] = v; await ctx.close();
  }
  for (const [k, by] of Object.entries(all)) for (const size of Object.keys(by)) assert(by[size] === by.computer, `${k}: ${size} is not the same as a computer`);
});

test('a dashed line is still dashed in the print', async () => {
  const { ctx, page } = await open('computer', { phases: 2 }); await page.evaluate(() => { state.phases = [{ objects: state.objects = [{ type: 'dashed-arrow', color: '#ff00ff', lineWidth: 3, x1: 100, y1: 300, x2: 900, y2: 300 }], tokens: state.tokenPositions = [{ team: 'blue', label: 'A', pct: [.5, .1] }] }]; });
  const gaps = await (await print(page)).evaluate(() => { const i = document.images[0], c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = x.getImageData(c.width * .15, c.height / 2, c.width * .6, 1).data; let n = 0, was = true; for (let p = 0; p < d.length; p += 4) { const on = d[p] > 200 && d[p + 1] < 90; if (was && !on) n++; was = on; } return n; });
  assert(gaps > 20 && gaps < 80, `${gaps} gaps`); await ctx.close();
});

const pages = async sheet => ((await sheet.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type \/Page\b/g) || []).length;
for (const [n, sheets] of [[1, 1], [2, 1], [4, 1], [5, 2], [10, 3]]) test(`${n} phases: numbered, on ${sheets} page${sheets > 1 ? 's' : ''}`, async () => {
  const { ctx, page } = await open('computer', { phases: n > 1 ? n : 0 }); const sheet = await print(page);
  assert(await sheet.locator('img').count() === n, `${await sheet.locator('img').count()} pictures`);
  const says = await sheet.locator('figcaption').allTextContents(); assert(says.join() === (n > 1 ? Array.from({ length: n }, (_, i) => `Phase ${i + 1}`).join() : ''), says.join());
  assert(new Set(await sheet.locator('img').evaluateAll(l => l.map(i => i.src))).size === n, 'the same phase twice');
  assert(await pages(sheet) === sheets, `${await pages(sheet)} pages`); await ctx.close();
}, 'chromium');

test('a session prints every phase of its plays, with the notes', async () => {
  const { ctx, page } = await open('computer', { phases: 3 });
  const sheet = await print(page, () => { saveCurrentPhase(); const play = (id, notes, phases) => ({ id, name: `Play ${id}`, notes, courtId: 'football_full', positions: 2, objects: phases[0].objects, tokens: phases[0].tokens, phases });
    state.savedTactics = [play(1, 'Go <early>', state.phases), play(2, '', state.phases.slice(0, 1))]; _presentSession = { name: 'Monday', plays: [{ tacticId: 1, duration: 10 }, { tacticId: 2 }] }; exportSessionPDF(); });
  assert(await sheet.locator('img').count() === 4, `${await sheet.locator('img').count()} pictures`); const text = await sheet.locator('body').innerText();
  assert(/1\. Play 1 · 10 min/.test(text) && /Go <early>/.test(text) && /Phase 3/.test(text) && /2\. Play 2/.test(text) && /1\s+Play 1\s+10 min/.test(text), text); assert(await pages(sheet) === 3, `${await pages(sheet)} pages`); await ctx.close();
}, 'chromium');

for (const n of [0, 5]) test(`the print page fits a phone, ${n || 1} phase${n ? 's' : ''}`, async () => {
  const { ctx, page } = await open('small phone', { phases: n, plan: 'club' }); const sheet = await print(page); await sheet.waitForTimeout(200);
  const got = await sheet.evaluate(() => ({ wide: document.documentElement.scrollWidth, screen: innerWidth, out: [...document.querySelectorAll('button,img')].filter(e => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth + 1; }).length, low: Math.min(...[...document.querySelectorAll('button')].map(b => b.offsetHeight)) }));
  assert(got.screen === 360 && got.wide <= 360 && !got.out && got.low >= 40, JSON.stringify(got)); await ctx.close();
});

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
  // Printing to a file, and reading a clip back, work in Chromium only.
  const queue = wanted.filter(t => !t.only || t.only === engine), left = wanted.length - queue.length;
  if (left) console.log(`  – [${engine}] ${left} tests are for Chromium only`);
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
