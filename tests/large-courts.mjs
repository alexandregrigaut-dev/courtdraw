// The court as large as the screen allows, on every device and for every court.
//
// The board is 1000 x 600 and is kept, sent and printed that way. Which part of
// it is seen at the start, and how large, is decided in startView(): the lines
// with room for a player behind them, and everything that stands or is drawn
// further out in any phase. Two fingers still reach the whole board.
//
// Run: node tests/large-courts.mjs [part of a test name]      ENGINES=chromium,webkit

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
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

// The code that opens and hides the bars, and the install banner, live in the
// script that loads Firebase, so that has to load.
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
const ANSWERED = JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() });
const KNOWN = { cd_welcomed: '1', cd_board_hint: '1', cd_zoom_hint: '1', pwa_banner_dismissed: '1', toolbar_pinned: '1', courtdraw_matchday_dismissed: '1', courtdraw_matchchart_dismissed: '1' };
const SIZES = [[382, 678], [951, 586], [938, 660], [390, 844], [360, 740], [820, 1180], [1180, 820], [1440, 900]];

let browser, engine;
async function open([width, height], { court = 'tennis_singles', storage = {}, hash = '', touch = width < 1400 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (v !== null && localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: ANSWERED, courtdraw_free_court: court, ...KNOWN, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(`${BASE}/courtdraw-app.html${hash ? '' : `?court=${court}`}${hash}`);
  await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome);
  await page.evaluate(HELP);
  await page.waitForTimeout(400);
  return { ctx, page };
}
// In the page: where a point of the board is on the screen, and what is seen.
const HELP = `
  window.onScreen = (x, y) => { const r = canvas.getBoundingClientRect(), up = state.portraitRotated;
    return up ? [r.right - y / 600 * r.width, r.top + x / 1000 * r.height] : [r.left + x / 1000 * r.width, r.top + y / 600 * r.height]; };
  window.lines = () => { let x1 = 1000, y1 = 600, x2 = 0, y2 = 0;
    for (const e of document.querySelectorAll('#court-svg :is(rect, line, circle, ellipse, path, polygon, polyline)')) {
      if (e.closest('defs, clipPath') || e.hasAttribute('clip-path')) continue;
      const b = e.getBBox(); if (b.width >= 1000) continue;
      x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height); }
    return x2 > x1 ? [x1, y1, x2, y2] : [0, 0, 1000, 600]; };
  window.areaNow = () => { const b = document.getElementById('board-area').getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; };
  window.boxNow = ([x1, y1, x2, y2]) => { const a = onScreen(x1, y1), b = onScreen(x2, y2);
    return { left: Math.min(a[0], b[0]), right: Math.max(a[0], b[0]), top: Math.min(a[1], b[1]), bottom: Math.max(a[1], b[1]) }; };
  window.put = (id, tokens, phases) => { state.courtId = id; document.getElementById('court-svg').innerHTML = COURTS.find(c => c.id === id).svg();
    state.zoom = 1; state.panX = state.panY = 0;
    state.objects = []; state.tokenPositions = tokens || getDefaultTokensForCourt(id); state.phases = phases || [{ objects: [], tokens: structuredClone(state.tokenPositions) }]; state.currentPhase = 0;
    syncCanvas(); renderTokensFromState(); };
  window.unseen = () => { const a = areaNow(); return [...document.querySelectorAll('.player-token')].filter(e => { const b = e.getBoundingClientRect(); return b.left < a.left - 1 || b.top < a.top - 1 || b.right > a.right + 1 || b.bottom > a.bottom + 1; }).map(e => e.textContent.trim()); };
`;
const resetSeen = page => page.evaluate(() => document.getElementById('btn-reset-zoom').offsetParent !== null || getComputedStyle(document.getElementById('btn-reset-zoom')).display !== 'none');
// Two fingers around the middle of the board, from one distance to another.
const pinch = (page, from, to, end = true) => page.evaluate(([from, to, end]) => {
  const el = document.getElementById('court-container'), a = areaNow(), cx = (a.left + a.right) / 2, cy = (a.top + a.bottom) / 2;
  const fire = (type, d, both = true) => { const ts = both ? [-d / 2, d / 2].map((k, i) => new Touch({ identifier: i, target: el, clientX: cx + k, clientY: cy })) : []; el.dispatchEvent(new TouchEvent(type, { touches: ts, targetTouches: ts, changedTouches: ts, bubbles: true, cancelable: true })); };
  fire('touchstart', from); for (let i = 1; i <= 4; i++) fire('touchmove', from + (to - from) * i / 4); if (end) fire('touchend', to, false);
}, [from, to, end]);

for (const size of SIZES) test(`${size.join(' x ')}: every court is as large as the free space allows, with room behind the lines, in its own proportions`, async () => {
  const { ctx, page } = await open(size);
  const wrong = await page.evaluate(() => {
    const out = [];
    for (const { id } of COURTS) {
      put(id); if (unseen().length) out.push(`${id}: not seen: ${unseen()}`);
      put(id, [{ team: 'blue', label: 'A', pct: [(lines()[0] + lines()[2]) / 2000, .5] }]);
      const a = areaNow(), l = lines(), c = boxNow(l), up = state.portraitRotated, r = canvas.getBoundingClientRect();
      const wide = r.width / (up ? 600 : 1000), high = r.height / (up ? 1000 : 600);
      if (Math.abs(wide / high - 1) > 0.002) out.push(`${id}: stretched ${wide} / ${high}`);
      const room = [c.left - a.left, a.right - c.right, c.top - a.top, a.bottom - c.bottom].map(Math.round);
      if (id === 'whiteboard') { if (Math.min(...room) < -1) out.push(`${id}: cut ${room}`); continue; }
      if (Math.min(...room) < (id === 'australian_rules' ? 20 : 24)) out.push(`${id}: no room for a player behind a line: ${room}`);
      if (Math.min(room[0] + room[1], room[2] + room[3]) > 78) out.push(`${id}: could be larger: ${room}`);
      // The half pitch is drawn on the left half of its ground.
      if (id !== 'football_half' && (Math.abs(room[0] - room[1]) > 40 || Math.abs(room[2] - room[3]) > 40)) out.push(`${id}: not in the middle: ${room}`);
      if (getComputedStyle(document.getElementById('btn-reset-zoom')).display !== 'none') out.push(`${id}: Reset zoom at the start`);
      const cut = [...document.querySelectorAll('#court-svg text')].filter(t => { const b = t.getBBox(), s = boxNow([b.x, b.y, b.x + b.width, b.y + b.height]); return getComputedStyle(t).visibility !== 'hidden' && (s.left < a.left || s.right > a.right || s.top < a.top || s.bottom > a.bottom); });
      if (cut.length) out.push(`${id}: words cut by the edge: ${cut.map(t => t.textContent)}`);
    }
    return out;
  });
  assert(!wrong.length, wrong.slice(0, 6).join(' | ')); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
}, 'chromium');

test('players and lines outside the court are seen from the start, those of a later phase too', async () => {
  for (const size of [[951, 586], [390, 844]]) {
    const { ctx, page } = await open(size);
    const got = await page.evaluate(() => {
      const t = (...pct) => ({ team: 'blue', label: 'A', pct }), out = [], line = { type: 'arrow', color: '#fff', lineWidth: 3, x1: 20, y1: 20, x2: 980, y2: 580, points: [[20, 20], [980, 580]] };
      const seen = (what, ...points) => { const a = areaNow(); for (const p of points) { const [x, y] = onScreen(...p); if (x < a.left || x > a.right || y < a.top || y > a.bottom) out.push(`${what}: ${p}`); } };
      put('tennis_singles', [t(.5, .5), t(.5, .02), t(.02, .98)]); if (unseen().length) out.push('players');
      const one = [t(.5, .5)], two = [t(.5, .03)];
      put('tennis_singles', structuredClone(one), [{ objects: [], tokens: one }, { objects: [], tokens: two }]); seen('phase 2', [500, 18]);
      put('tennis_singles', structuredClone(one), [{ objects: [], tokens: one }, { objects: [line], tokens: one }]); seen('line', [20, 20], [980, 580]);
      return out;
    });
    assert(!got.length, `${size}: ${got.join(' | ')}`); await ctx.close();
  }
});

test('a line and a player end where the finger is, and are kept as before', async () => {
  for (const size of [[951, 586], [390, 844], [1440, 900]]) {
    const { ctx, page } = await open(size);
    const { from, to, tok, there } = await page.evaluate(() => { setTool('arrow'); return { from: onScreen(300, 230), to: onScreen(640, 380), tok: onScreen(...[0, 1].map(i => state.tokenPositions[0].pct[i] * [1000, 600][i])), there: onScreen(420, 200) }; });
    await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await page.mouse.move(...to, { steps: 4 }); await page.mouse.up();
    await page.evaluate(() => setTool('select'));
    await page.mouse.move(...tok); await page.mouse.down(); await page.mouse.move(...there, { steps: 6 }); await page.mouse.up();
    const [end, pct] = await page.evaluate(() => [state.objects[0]?.points.at(-1), state.tokenPositions[0].pct]);
    assert(end && Math.hypot(end[0] - 640, end[1] - 380) < 8, `${size}: line ends at ${end}`);
    assert(Math.hypot(pct[0] * 1000 - 420, pct[1] * 600 - 200) < 8, `${size}: player at ${pct}`);
    await ctx.close();
  }
});

test('a player pulled beyond the edge stays on the screen', async () => {
  for (const size of [[951, 586], [390, 844]]) {
    const { ctx, page } = await open(size); await page.evaluate(() => setTool('select'));
    for (const [x, y] of [[-40, -40], [size[0] + 40, size[1] + 40]]) {
      const b = await page.locator('.player-token').first().boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(size[0] / 2, size[1] / 2, { steps: 3 }); await page.mouse.move(x, y, { steps: 5 }); await page.mouse.up();
      const lost = await page.evaluate(() => unseen()); assert(!lost.length, `${size}: ${lost}`);
    }
    await ctx.close();
  }
});

test('two fingers: closer, out to the whole board and not further, and back with Reset zoom or two taps', async () => {
  for (const size of [[951, 586], [390, 844]]) {
    const { ctx, page } = await open(size); const place = () => page.evaluate(() => { const r = canvas.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); });
    const start = await place(); assert(!(await resetSeen(page)), 'Reset zoom at the start');
    await pinch(page, 100, 200); assert(Math.abs(await page.evaluate(() => state.zoom) - 2) < .01, 'not twice as large'); assert(await resetSeen(page), 'no Reset zoom');
    await page.evaluate(() => document.getElementById('btn-reset-zoom').click()); assert(await place() === start, `Reset: ${await place()} for ${start}`); assert(!(await resetSeen(page)), 'Reset zoom stays');
    await pinch(page, 300, 30);
    const all = await page.evaluate(() => { const a = areaNow(), c = boxNow([0, 0, 1000, 600]); return [c.left - a.left, a.right - c.right, c.top - a.top, a.bottom - c.bottom].map(Math.round); });
    assert(Math.min(...all) >= -1, `${size}: not the whole board: ${all}`); assert(Math.min(all[0] + all[1], all[2] + all[3]) < 40, `${size}: smaller than the whole board: ${all}`);
    assert(await resetSeen(page), 'no Reset zoom when zoomed out');
    await page.evaluate(() => { state.zoom = 1; state.panX = state.panY = 0; applyZoom(); }); assert(await place() === start, 'back');
    // Moved to every corner: the board has no edge that cannot be reached, and no gap opens beside it.
    for (const [x, y] of [[9999, 9999], [-9999, -9999]]) {
      const gap = await page.evaluate(([x, y]) => { state.zoom = 3; state.panX = x; state.panY = y; applyZoom(); const el = document.getElementById('board-area').getBoundingClientRect(), c = boxNow([0, 0, 1000, 600]);
        return x > 0 ? [c.left - el.left, c.top - el.top] : [el.right - c.right, el.bottom - c.bottom]; }, [x, y]);
      assert(gap.every(g => g > -2 && g < 60), `${size}: the edge of the board is ${gap} from the edge of the screen`);
    }
    await page.evaluate(() => resetZoom()); assert(await place() === start, 'back from a corner'); await ctx.close();
  }
}, 'chromium');

test('Undo, another phase and a formation show whoever stands outside the view', async () => {
  const { ctx, page } = await open([951, 586]);
  const got = await page.evaluate(() => {
    const t = (...pct) => ({ team: 'blue', label: 'A', pct }), out = [];
    put('tennis_singles', [t(.5, .5)]);
    state.phases.push({ objects: [], tokens: [t(.5, .02)] }); showPhase(1); if (unseen().length) out.push('phase');
    put('tennis_singles', [t(.5, .02)]); const before = boardNow(); state.tokenPositions[0].pct = [.5, .5]; remember(before); saveCurrentPhase(); syncCanvas(); renderTokensFromState(); undo(); if (unseen().length) out.push('undo');
    return out;
  });
  assert(!got.length, got.join()); await ctx.close();
});

test('presentation, turning the phone and the shared board use the whole space as well', async () => {
  const { ctx, page } = await open([390, 844], { court: 'basketball_full' });
  const tight = () => page.evaluate(() => { const a = areaNow(), c = boxNow(lines()), room = [c.left - a.left, a.right - c.right, c.top - a.top, a.bottom - c.bottom].map(Math.round); return Math.min(...room) >= 20 && Math.min(room[0] + room[1], room[2] + room[3]) <= 116 && !unseen().length ? '' : `${room} ${unseen()}`; });
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(500); assert(!(await tight()), `turned: ${await tight()}`);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500); assert(!(await tight()), `turned back: ${await tight()}`);
  assert(await page.evaluate(() => state.zoom) === 1 && !(await resetSeen(page)), 'zoomed after turning');
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(400);
  await page.evaluate(() => { state.isPro = true; state.isClub = true; enterPresentation(); }); await page.waitForTimeout(500); assert(!(await tight()), `presentation: ${await tight()}`);
  await page.evaluate(() => exitPresentation()); await page.waitForTimeout(500); assert(!(await tight()), `after it: ${await tight()}`);
  await ctx.close();
  const play = Buffer.from(encodeURIComponent(JSON.stringify({ name: 'Test', courtId: 'basketball_full', objects: [], tokens: [{ team: 'blue', label: 'A', pct: [.3, .5] }, { team: 'red', label: 'B', pct: [.5, .03] }], phases: [] }))).toString('base64');
  const s = await open([951, 586], { hash: `#s=${play}` });
  const r = await s.page.evaluate(() => [canvas.getBoundingClientRect().width / Math.min(1000, areaNow().right - areaNow().left), unseen().join()]);
  assert(!r[1], `shared: not seen ${r[1]}`); await s.ctx.close();
});

test('a photo lies over the whole board', async () => {
  const { ctx, page } = await open([951, 586]);
  const c = await page.evaluate(() => { document.body.classList.add('media-active'); syncCanvas(); const a = document.getElementById('board-area').getBoundingClientRect(), r = canvas.getBoundingClientRect(); return [r.left - a.left, a.right - r.right, r.top - a.top, a.bottom - r.bottom].map(Math.round); });
  assert(Math.min(...c) >= 0, `cut: ${c}`); await ctx.close();
});

test('a saved play stays the same, and the picture does not depend on the screen', async () => {
  const pictures = {};
  for (const size of [[951, 586], [390, 844], [1440, 900]]) {
    const { ctx, page } = await open(size, { court: 'padel' });
    const got = await page.evaluate(async () => {
      const out = {};
      for (const id of ['tennis_singles', 'basketball_half', 'football_full', 'padel', 'ice_hockey', 'australian_rules', 'squash', 'whiteboard']) {
        const phases = [{ objects: [{ type: 'arrow', color: '#ef4444', lineWidth: 3, x1: 200, y1: 200, x2: 500, y2: 320, points: [[200, 200], [350, 230], [500, 320]] }], tokens: [{ team: 'blue', label: 'A', pct: [.31, .42] }, { team: 'red', label: 'B', pct: [.7, .05] }] }];
        put(id, structuredClone(phases[0].tokens), structuredClone(phases)); state.objects = structuredClone(phases[0].objects); syncCanvas(); saveCurrentPhase();
        if (JSON.stringify(state.phases) !== JSON.stringify(phases)) out[id] = 'CHANGED';
        else { const c = document.createElement('canvas'); c.width = 500; c.height = 300; paintBoard(c.getContext('2d'), await boardArt(id, 500, 300), state.objects, state.tokenPositions); out[id] = c.toDataURL().length + ':' + [...c.toDataURL()].reduce((h, x) => (h * 31 + x.charCodeAt(0)) | 0, 7); }
      }
      return out;
    });
    for (const [id, v] of Object.entries(got)) { assert(v !== 'CHANGED', `${size} ${id}: the play changed`); assert((pictures[id] ||= v) === v, `${id}: another picture at ${size}`); }
    await ctx.close();
  }
}, 'chromium');

test('the drawing layer never gets larger than a phone or a tablet can hold', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1300 }, deviceScaleFactor: 3, serviceWorkers: 'block' }); await ctx.route(u => u.origin !== BASE, r => r.abort());
  const page = await ctx.newPage(); await page.goto(`${BASE}/courtdraw-app.html?court=basketball_half`); await page.waitForFunction(() => document.querySelector('.player-token')); await page.waitForTimeout(400);
  const n = await page.evaluate(() => canvas.width * canvas.height); assert(n > 8e6 && n <= 14.1e6, `${n} pixels`); await ctx.close();
}, 'chromium');

// ── Zoom with two fingers ──
const hint = page => page.evaluate(() => { const e = document.getElementById('zoom-hint'); return e && !e.hidden ? e.textContent : ''; });
const NEW = { cd_zoom_hint: null };
test('the hint comes once, beside the court, and goes at the first touch', async () => {
  for (const size of [[951, 586], [390, 844], [820, 1180]]) {
    const { ctx, page } = await open(size, { storage: NEW });
    await page.waitForFunction(() => !document.getElementById('zoom-hint').hidden);
    const r = await page.evaluate(() => { const b = document.getElementById('zoom-hint').getBoundingClientRect(), hit = o => b.left < o.right && b.right > o.left && b.top < o.bottom && b.bottom > o.top;
      return [document.getElementById('zoom-hint').textContent, hit(boxNow(lines())), [...document.querySelectorAll('.player-token, #app-header, #toolbar, #phase-bar')].filter(e => hit(e.getBoundingClientRect())).length, b.left >= 0 && b.right <= innerWidth]; });
    assert(r[0] === 'Zoom with two fingers' && !r[1] && !r[2] && r[3], `${size}: ${r}`);
    await page.touchscreen.tap(size[0] / 2, size[1] / 2); assert(!(await hint(page)), `${size}: it stays after a touch`);
    await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); await page.waitForTimeout(3200); assert(!(await hint(page)), `${size}: a second time`);
    await ctx.close();
  }
});
test('it goes by itself', async () => {
  const { ctx, page } = await open([390, 844], { storage: NEW });
  await page.waitForFunction(() => !document.getElementById('zoom-hint').hidden); await page.waitForFunction(() => document.getElementById('zoom-hint').hidden, null, { timeout: 7000 }); await ctx.close();
});
test('it does not come with a mouse, nor together with another message', async () => {
  const mouse = await open([1440, 900], { storage: NEW }); await mouse.page.waitForTimeout(3200); assert(!(await hint(mouse.page)), 'with a mouse'); await mouse.ctx.close();
  const { ctx, page } = await open([390, 844], { storage: NEW });
  await page.evaluate(() => { window.both = false; window.openBefore = [...document.querySelectorAll('.modal-backdrop.open')].map(e => e.id); showToast('Saved', 3000); const t = document.getElementById('toast'), h = document.getElementById('zoom-hint'); window.watch = setInterval(() => { if (!h.hidden && t.classList.contains('show')) window.both = true; }, 30); });
  await page.waitForTimeout(2200); assert(!(await hint(page)), 'with a toast');
  await page.waitForFunction(() => !document.getElementById('zoom-hint').hidden); await page.evaluate(() => showToast('Saved')); assert(!(await hint(page)), 'a toast came and it stayed');
  assert(!(await page.evaluate(() => window.both)), 'both at once'); await ctx.close();
  const w = await open([390, 844], { storage: NEW }); await w.page.evaluate(() => openModal('modal-court-picker')); await w.page.waitForTimeout(3200); assert(!(await hint(w.page)), 'over a window'); await w.ctx.close();
});

// ── A board inside another page ──
test('the embed shows the court just as large, and everything outside it', async () => {
  for (const [w, h] of [[640, 420], [360, 300]]) for (const [court, far] of [['tennis_singles', 0], ['basketball_half', 0], ['tennis_singles', 1]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } }); const page = await ctx.newPage();
    await ctx.route(u => u.origin !== BASE, r => r.abort());
    const play = { courtId: court, tokens: [{ team: 'blue', label: 'A', pct: [.4, .5] }], objects: [], phases: far ? [{ objects: [], tokens: [{ team: 'blue', label: 'A', pct: [.4, .5] }] }, { objects: [], tokens: [{ team: 'blue', label: 'B', pct: [.5, .04] }] }] : [] };
    await page.goto(`${BASE}/embed.html#s=${Buffer.from(encodeURIComponent(JSON.stringify(play))).toString('base64')}`); await page.waitForSelector('#board-svg-holder svg');
    const [v, m] = await page.evaluate(() => { const s = document.querySelector('#board-svg-holder svg'), h = document.getElementById('board-svg-holder'), m = s.getScreenCTM(); return [s.getAttribute('viewBox').split(' ').map(Number), [m.a / m.d, h.clientWidth / h.clientHeight]]; });
    assert(Math.abs(m[0] - 1) < .001, 'stretched');
    const [x1, y1, x2, y2] = { tennis_singles: [69, 148, 932, 452], basketball_half: [275, 69, 726, 532] }[court];
    assert(v[0] <= x1 - 25 && v[1] <= y1 - 25 && v[0] + v[2] >= x2 + 25 && v[1] + v[3] >= y2 + 25, `${w} ${court}: cut ${v}`);
    if (far) assert(v[1] <= 0.5, `the player of phase 2 is not seen: ${v}`);
    else assert(v[2] - (x2 - x1) < 90 || v[3] - (y2 - y1) < 90, `${w} ${court}: could be larger ${v}`);
    await ctx.close();
  }
});

const only = process.argv[2]; let passed = 0, failed = 0;
for (engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  const mine = tests.filter(t => (!t.only || t.only === engine) && (!only || t.name.includes(only)));
  if (!mine.length) continue;
  try { browser = await pw[engine].launch(); }
  catch (e) {
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${mine.length} tests did NOT run`); continue;
  }
  const queue = [...mine];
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
process.exit(failed || !passed ? 1 : 0);
