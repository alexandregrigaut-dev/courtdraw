// The first minutes of a new coach: the hint, the colours, the first message,
// the name of a play and how it travels with the link.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/first-visit.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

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
const SIZES = { 'narrowest phone': { width: 320, height: 640 }, phone: { width: 390, height: 760 }, 'small phone': { width: 360, height: 640 }, 'phone sideways': { width: 760, height: 390 }, 'small phone sideways': { width: 640, height: 360 }, tablet: { width: 768, height: 1024 }, computer: { width: 1280, height: 760 } };
const STORED = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1' };
const PEN = { type: 'arrow', color: '#ef4444', lineWidth: 3, x1: 100, y1: 100, x2: 400, y2: 100 };
async function open(size, { plan = 'free', court = 'football_full', phases = 0, storage = {}, ...how } = {}) {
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


// Draws from one place of the court to another with the tool in use.
const draw = (page, [x1, y1] = [300, 250], [x2, y2] = [560, 330]) => page.evaluate(([a, b]) => {
  const at = ([nx, ny]) => { const p = n2c(nx, ny), r = canvas.getBoundingClientRect(); return state.portraitRotated ? { clientX: r.right - ny / 600 * r.width, clientY: r.top + nx / 1000 * r.height } : { clientX: r.left + p.x, clientY: r.top + p.y }; };
  const fire = (type, p) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, ...at(p) }));
  fire('pointerdown', a); for (let i = 1; i <= 6; i++) fire('pointermove', [a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6]); fire('pointerup', b); return state.objects.at(-1);
}, [[x1, y1], [x2, y2]]);
// In the free place of the court on a computer, in the row under it elsewhere.
const hint = page => page.evaluate(() => { for (const id of ['board-hint', 'board-strip']) { const h = document.getElementById(id), r = h?.getBoundingClientRect(); if (r?.width && h.checkVisibility({ visibilityProperty: true }) && /Pull a player/.test(h.textContent) && !document.querySelector('.modal-backdrop.open')) return { words: h.textContent.trim(), row: id === 'board-strip', box: [r.left, r.top, r.right, r.bottom] }; } return null; });
// The hint comes with the next picture the browser draws, and a browser that has
// just started may take a moment for that.
const shown = async page => { await page.waitForFunction(() => ['board-hint', 'board-strip'].some(id => { const h = document.getElementById(id); return h.getBoundingClientRect().width && /Pull a player/.test(h.textContent); })).catch(() => {}); return hint(page); };

test('the first board says what to do, beside the players, until the first touch and only once', async () => {
  for (const size of ['phone', 'small phone', 'tablet', 'phone sideways', 'computer']) for (const court of ['football_full', 'basketball_half', 'tennis_singles']) {
    const { ctx, page } = await open(size, { court }), h = await shown(page); assert(h && ['Pull a player to move it. Start beside one to draw.', ...(/small/.test(size) ? ['Pull a player. Draw beside one.'] : [])].includes(h.words) && h.row === (size !== 'computer'), `${size} ${court}: ${JSON.stringify(h)}`);
    const bad = await page.evaluate(([l, t, r, b, row]) => { const over = e => { const q = e.getBoundingClientRect(); return q.width && q.left < r && q.right > l && q.top < b && q.bottom > t; };
      return [...(row ? [] : [...document.querySelectorAll('.player-token')].filter(over).map(e => e.textContent || 'the ball')), ...['app-header', 'toolbar', ...(row ? [] : ['phase-bar'])].filter(id => { const e = document.getElementById(id); return e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && over(e); }), l < 0 || r > innerWidth || t < 0 || b > innerHeight ? 'outside' : ''].filter(Boolean).join(); }, [...h.box, h.row]);
    assert(!bad, `${size} ${court}: over ${bad}`);
    assert(h.row || await page.evaluate(([l, t, r, b]) => !document.elementFromPoint((l + r) / 2, (t + b) / 2)?.closest('#board-hint'), h.box), 'it takes the finger');
    if (court === 'football_full') { await draw(page); assert(!await hint(page), `${size}: still there after a drawing`); await page.evaluate(() => { state.objects = []; redrawAll(); renderTokensFromState(); }); assert(!await hint(page), 'it came back'); }
    else { await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); await page.waitForTimeout(600); assert(!await hint(page), `${size} ${court}: again on the second visit`); }
    await ctx.close();
  }
});
test('no hint for a coach who has drawn before, on a shared play or under a window', async () => {
  let { page } = await open('phone', { storage: { courtdraw_free_court: 'football_full' } }); assert(!await hint(page), 'a coach with a free court');
  ({ page } = await open('phone')); await page.evaluate(() => openCourtPicker()); assert(!await hint(page), 'under the court list'); await page.evaluate(() => closeModal('modal-court-picker')); assert(await shown(page), 'gone for good');
  const link = await page.evaluate(() => btoa(encodeURIComponent(JSON.stringify({ courtId: 'futsal', objects: [], tokens: state.tokenPositions, positions: 2 }))));
  ({ page } = await open('phone')); await page.goto('about:blank'); await page.evaluate(() => 0); await page.goto(`${BASE}/app#s=${encodeURIComponent(link)}`); await page.waitForFunction(() => document.body.classList.contains('share-view')); await page.waitForTimeout(500); assert(!await hint(page), 'on a shared play');
});

test('the full screen of a fresh board shows the court without the hint, and it is there again after Exit', async () => {
  for (const size of ['phone', 'phone sideways', 'tablet', 'computer']) {
    const { ctx, page } = await open(size, { court: 'basketball_half' }); assert(await shown(page), `${size}: no hint on the board`);
    await page.evaluate(() => enterPresentation()); await page.waitForFunction(() => document.body.classList.contains('presentation-mode')); await page.waitForTimeout(400);
    const over = await page.evaluate(() => ['board-hint', 'board-strip', 'zoom-hint', 'players-hint'].filter(id => document.getElementById(id).checkVisibility({ visibilityProperty: true }))); assert(!over.length, `${size}: ${over} on the full screen`);
    await page.evaluate(() => exitPresentation()); assert(await shown(page), `${size}: gone after Exit`); await ctx.close();
  }
});

test('Arrow starts yellow and Dash light blue, until the coach takes a colour for everything', async () => {
  const { page } = await open('computer'); assert((await draw(page)).color === '#fbbf24', 'Arrow'); await page.evaluate(() => setTool('dashed-arrow')); assert((await draw(page, [300, 400], [500, 420])).color === '#60a5fa', 'Dash');
  assert(await page.evaluate(() => { saveToStorage(); return localStorage.getItem('courtdraw_color'); }) === null, 'a colour nobody took is remembered');
  const lit = () => page.evaluate(() => [...document.querySelectorAll('.color-dot.active')].map(d => d.getAttribute('aria-label')).join()); assert(await lit() === 'Color: #60a5fa', `lit: ${await lit()}`); await page.evaluate(() => setTool('arrow')); assert(await lit() === 'Color: #fbbf24', `lit: ${await lit()}`);
  await page.locator('.color-dot[aria-label="Color: #22c55e"]').dispatchEvent('pointerdown'); for (const t of ['arrow', 'dashed-arrow', 'line']) { await page.evaluate(t => setTool(t), t); assert((await draw(page, [300, 150], [520, 180])).color === '#22c55e', `${t} after green`); } assert(await lit() === 'Color: #22c55e', await lit());
  await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); assert(await page.evaluate(() => state.color) === '#22c55e', 'forgotten');
});
test('a colour from before is kept, also one that is no longer in the row', async () => {
  for (const c of ['#ef4444', '#3b82f6', '#f59e0b']) { const { ctx, page } = await open('computer', { storage: { courtdraw_color: c } }); assert((await draw(page)).color === c, c); await ctx.close(); }
  const { page } = await open('computer', { storage: { courtdraw_color: 'red;x' } }); assert((await draw(page)).color === '#fbbf24', 'nonsense');
});
test('on sand and on ice the first colours are dark enough to see', async () => {
  const { page } = await open('computer');
  const pale = await page.evaluate(() => { const lum = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0), con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    const out = []; state.isPro = true; for (const c of COURTS) { const d = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); d.innerHTML = c.svg(); const ground = [...d.querySelectorAll('rect,ellipse,path')].filter(e => /^#[0-9a-f]{6}$/i.test(e.getAttribute('fill') || '') && +e.getAttribute('width') !== 1000).map(e => e.getAttribute('fill'))[0]; if (!ground) continue; state.courtId = c.id; for (const t of ['arrow', 'dashed-arrow']) { const k = con(penColor(t), ground); if (k < 1.9) out.push(`${c.id} ${t} ${k.toFixed(1)}`); } } return out; });
  assert(!pale.length, pale.join(', '));
});

test('on a computer Dash stands next to Arrow, and Save and Share are still there', async () => {
  for (const w of [901, 1024, 1280]) { const { ctx, page } = await open('computer', { viewport: { width: w, height: 760 }, screen: { width: w, height: 760 } });
    const bad = await page.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect(), a = b('[data-tool="arrow"]'), d = b('[data-tool="dashed-arrow"]'), out = []; if (document.getElementById('toolbar').classList.contains('tb-expanded')) out.push('More is open'); if (!d.width || d.left < a.right - 1 || d.left > a.right + 20) out.push(`Dash at ${d.left}, Arrow to ${a.right}`);
      for (const s of ['[data-tool="dashed-arrow"]', '#btn-save', '#btn-share']) { const e = document.querySelector(s), r = e?.getBoundingClientRect(); if (!r?.width || r.right > innerWidth + 1 || !e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) out.push(`${s} is not free`); } return out.join(); });
    assert(!bad, `${w}: ${bad}`); await ctx.close(); }
});

test('the first drawing gives the court, and says how to send the play', async () => {
  const { page } = await open('phone', { court: 'basketball_half' }); await draw(page); await page.waitForTimeout(1300); const said = [await page.locator('#board-strip').evaluate(e => [...e.children].map(c => c.textContent).join(' '))];
  assert(/Yours, free\.\s+Make it move:\s+\+ Step\s+Share\s+Save/.test(said[0]) && !said.some(m => /pro\b|upgrade|34 sports/i.test(m)), said.join(' | ')); assert(await page.evaluate(() => state.freeCourt) === 'basketball_half', 'no free court');
});

test('lines are a little thicker on a phone, and the same in a picture', async () => {
  const wide = size => open(size).then(async ({ ctx, page }) => { await draw(page); const got = await page.evaluate(() => { const o = state.objects.at(-1), seen = { set lineWidth(v) { this.w = v; } }, pen = (c) => { const real = c.canvas === canvas; return new Proxy({}, { get: (_, k) => (k === 'canvas' ? c.canvas : () => {}), set: (_, k, v) => { if (k === 'lineWidth') seen.w = v; return true; } }); };
    drawObject(pen({ canvas }), o); const screen = seen.w; drawObject(pen({ canvas: document.createElement('canvas') }), o); return [screen / (canvasW / 1000), seen.w / (canvasW / 1000), o.lineWidth]; }); await ctx.close(); return got; });
  const [onPhone, inPicture, kept] = await wide('phone'), [onComputer] = await wide('computer'); assert(kept === 3 && inPicture === 3 && onComputer === 3, JSON.stringify([kept, inPicture, onComputer])); assert(onPhone > 3.8 && onPhone < 4.6, `${onPhone}`);
});

test('Save asks for a name with an example, and finds one itself if there is none', async () => {
  const { page } = await open('phone', { plan: 'pro', court: 'basketball_half' }); await draw(page);
  for (const [open, box] of [['openSaveDialog', '#tactic-name-quick'], ['openSaveDialogFull', '#tactic-name-input']]) { const got = await page.evaluate(([f, b]) => { window[f](); const e = document.querySelector(b), v = [e.value, e.placeholder]; document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open')); return v; }, [open, box]); assert(got[0] === '' && got[1] === 'Name your play, for example Corner 1', `${open}: ${got}`); }
  const names = await page.evaluate(() => { for (const n of ['', '', 'Corner 1']) { openSaveDialog(); document.getElementById('tactic-name-quick').value = n; quickSaveTactic(); } return state.savedTactics.map(t => t.name); });
  assert(/^Basketball — \d+ [A-Z][a-z]+$/.test(names[0]) && names[1] === `${names[0]} (2)` && names[2] === 'Corner 1', names.join(' | '));
});

test('the link carries the name of the saved play, and no old one', async () => {
  const { page } = await open('computer', { plan: 'pro', court: 'basketball_half' }); await draw(page);
  const sent = () => page.evaluate(async () => { let url; const c = navigator.clipboard; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async u => { url = u; } } }); shareBoard(); await new Promise(r => setTimeout(r, 50)); return JSON.parse(decodeURIComponent(atob(new URL(url).searchParams.get('p')))).name; });
  assert(await sent() === undefined, 'a name before it was saved'); await page.evaluate(() => { openSaveDialog(); document.getElementById('tactic-name-quick').value = 'Corner 1'; quickSaveTactic(); }); assert(await sent() === 'Corner 1', 'after saving'); await draw(page, [300, 400], [500, 420]); assert(await sent() === 'Corner 1', 'after a change');
  await page.evaluate(() => clearBoard()); await draw(page); assert(await sent() === undefined, 'after clearing'); await page.evaluate(() => loadTactic(0)); await page.waitForTimeout(500); assert(await sent() === 'Corner 1', 'after opening it');
  await page.evaluate(() => { state.objects = []; switchCourt('futsal', false); }); await page.waitForTimeout(300); await draw(page); assert(await sent() === undefined, 'on another court');
  await page.evaluate(() => loadTactic(0)); await page.waitForTimeout(500); await page.evaluate(() => loadLibraryPlay(TACTICS_LIBRARY[0].id)).catch(() => 0);
});

test('a ready-made play that is shared unchanged keeps its name, a changed one is the coach\'s own', async () => {
  const { page } = await open('computer', { plan: 'pro', court: 'basketball_half' });
  const sent = () => page.evaluate(async () => { let url; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async u => { url = u; } } }); shareLink(); await new Promise(r => setTimeout(r, 50)); return JSON.parse(decodeURIComponent(atob(new URL(url).searchParams.get('p')))).name; });
  const load = async () => { await page.evaluate(() => loadCommunityPlay(TACTICS_LIBRARY.find(t => t.id === 'basketball_pick_and_roll'))); await page.waitForTimeout(500); };
  await load(); assert(await sent() === 'Pick and Roll', `unchanged: ${await sent()}`);
  await draw(page); assert(await sent() === undefined, 'after a line'); await page.evaluate(() => undo()); assert(await sent() === 'Pick and Roll', 'after undo');
  await page.evaluate(() => addPhase()); assert(await sent() === undefined, 'with one more phase');
  await load(); await page.evaluate(() => clearBoard()); await draw(page); assert(await sent() === undefined, 'after clearing');
  await load(); await page.evaluate(() => { openSaveDialog(); document.getElementById('tactic-name-quick').value = 'Ours'; quickSaveTactic(); }); assert(await sent() === 'Ours', 'the name it was saved under');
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
