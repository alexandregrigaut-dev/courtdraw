// Who is on the court: the sheet behind "Players".
//
// A player taken off keeps name, colour and place in every phase and comes back
// there. What is saved, sent and drawn holds only who is on; the others wait in a
// list of their own beside it (`off`), which an older app does not look at.
//
// Run: node tests/who-is-on.mjs [part of a test name]      ENGINES=chromium,webkit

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
const KNOWN = { cd_welcomed: '1', cd_board_hint: '1', cd_zoom_hint: '1', cd_players_hint: '1', pwa_banner_dismissed: '1', toolbar_pinned: '1', courtdraw_matchday_dismissed: '1', courtdraw_matchchart_dismissed: '1' };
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
  await page.waitForTimeout(400);
  return { ctx, page };
}

const T = (team, label, x, y) => ({ team, label, pct: [x, y] });
const same = (a, b, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const PHONES = [[360, 740], [390, 844], [440, 900]], SIDEWAYS = [[740, 360], [844, 390]], TABLETS = [[820, 1180], [1180, 820], [951, 586]];
const START = [T('blue', 'A', .2, .3), T('blue', 'C', .3, .6), T('red', 'B', .7, .7), T('red', 'B', .8, .3), T('ball', '', .5, .5)];
const moved = (tokens, by) => tokens.map(t => ({ ...t, pct: [t.pct[0] + by, t.pct[1]] }));
const PHASES = [START, moved(START, .02), moved(START, .05)];
const put = (page, phases = PHASES) => page.evaluate(phases => { state.isPro = true; state.objects = []; state.offPlayers = []; state.tokenPositions = structuredClone(phases[0]); state.phases = phases.map(tokens => ({ objects: [], tokens: structuredClone(tokens) })); state.currentPhase = 0;
  forgetSteps(); syncCanvas(); renderTokensFromState(); updatePhaseUI(); }, phases);
const all = page => page.evaluate(() => { saveCurrentPhase(); return state.phases.map(p => p.tokens); });
const names = tokens => tokens.map(t => (t.team === 'ball' ? 'ball' : t.team[0] + t.label)).join();
const onScreen = page => page.evaluate(() => [...document.querySelectorAll('#token-layer .player-token')].map(e => e.classList.contains('ball-token') ? 'ball' : (e.classList.contains('team-blue') ? 'b' : 'r') + e.textContent).join());
const sheet = page => page.locator('#players-sheet');
const openSheet = async page => { await page.click('#btn-players'); await page.waitForTimeout(250); };
const who = (page, i) => sheet(page).locator('[data-who]').nth(i);
const quick = (page, name) => sheet(page).getByRole('button', { name, exact: true });
const pressed = page => sheet(page).locator('.ps-chip[aria-pressed="true"]').allInnerTexts();
const undo = page => page.evaluate(() => undo()), redo = page => page.evaluate(() => redo());

test('"Players" stands right after Select, on the screen without scrolling, and "Add" is gone', async () => {
  for (const size of [...PHONES, ...SIDEWAYS, ...TABLETS, [1440, 900]]) {
    const { ctx, page } = await open(size); await page.evaluate(() => window._showPtChrome?.()); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const b = document.getElementById('btn-players'), box = b.getBoundingClientRect(), hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return { after: b.previousElementSibling.dataset.tool, words: b.textContent.trim(), hit: b.contains(hit), in: box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, add: [...document.querySelectorAll('#toolbar button')].some(e => /\bAdd\b/.test(e.textContent)) }; });
    assert(r.after === 'select' && /Players$/.test(r.words) && r.hit && r.in && !r.add, `${size}: ${JSON.stringify(r)}`); await ctx.close();
  }
});

test('all 38 courts: everybody is there as a button of at least 34 px with a name of its own', async () => {
  const { ctx, page } = await open([360, 740], { court: 'padel' }); await page.evaluate(() => { state.isPro = true; }); await openSheet(page);
  const wrong = [], courts = await page.evaluate(() => COURTS.map(c => c.id)); assert(courts.length >= 38, `${courts.length} courts`);
  for (const id of courts) {
    // The court fades while it changes, and its players come at the end of that.
    await page.evaluate(id => switchCourt(id, false), id); await page.waitForFunction(() => !document.getElementById('court-svg').classList.contains('switching'));
    const r = await page.evaluate(() => { const s = document.getElementById('players-sheet'), b = [...s.querySelectorAll('[data-who]')], box = e => e.getBoundingClientRect(), S = box(s);
      return { n: b.length, want: state.tokenPositions.length, small: b.filter(e => box(e).width < 34 || box(e).height < 34).length, names: new Set(b.map(e => e.getAttribute('aria-label'))).size, on: b.filter(e => e.getAttribute('aria-pressed') === 'true').length,
        wide: [s, document.getElementById('ps-body')].some(e => e.scrollWidth > e.clientWidth) || [...s.querySelectorAll('button')].some(e => box(e).left < S.left || box(e).right > S.right + .5), cut: b.filter(e => e.scrollWidth > e.clientWidth + 1).length, chips: [...s.querySelectorAll('.ps-chip:not(.ps-plus)')].map(e => e.innerText.trim()).join() }; });
    const parts = /^rugby/.test(id) ? ',Forwards,Backs' : '', chips = id === 'whiteboard' ? '' : 'Everyone,Team A,Team B,Only the ball' + parts;
    if (r.n !== r.want || r.small || r.names !== r.n || r.on !== r.n || r.wide || r.cut || r.chips !== chips) wrong.push(`${id}: ${JSON.stringify(r)}`);
  }
  assert(!wrong.length, wrong.join('; ')); same(page.wrong, []); await ctx.close();
});

test('the sheet leaves the whole court in view, and the court is as it was when it closes', async () => {
  for (const size of [...PHONES, ...SIDEWAYS, ...TABLETS, [1440, 900]]) for (const court of ['hurling', 'american_football']) {
    const { ctx, page } = await open(size, { court }), place = () => page.evaluate(() => { const b = canvas.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); });
    await page.evaluate(() => window._showPtChrome?.()); await page.waitForTimeout(400); const before = await place(), stored = JSON.stringify(await all(page)); await openSheet(page); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const s = document.getElementById('players-sheet').getBoundingClientRect(), h = document.getElementById('app-header').getBoundingClientRect(), t = [...document.querySelectorAll('#token-layer .player-token')].map(e => e.getBoundingClientRect());
      return { title: document.querySelector('#players-sheet h2').textContent, low: !document.querySelector('#players-sheet').classList.contains('side'), share: Math.round(100 * canvas.getBoundingClientRect().height / innerHeight), under: t.filter(b => b.left + b.width / 2 > s.left && b.right - b.width / 2 < s.right && b.bottom - b.height / 2 > s.top && b.top + b.height / 2 < s.bottom).length, off: t.filter(b => b.top + b.height / 2 < h.bottom - 1 || b.left < -9 || b.right > innerWidth + 9 || b.bottom > innerHeight + 9).length, sheet: [s.left, s.top, s.right, s.bottom].map(Math.round), in: s.left >= 0 && s.right <= innerWidth && s.top >= 0 && s.bottom <= innerHeight + 1 }; });
    assert(r.title === 'Who is on the court?' && r.low === (size[1] >= 700) && r.share >= 40 && !r.under && !r.off && r.in, `${size} ${court}: ${JSON.stringify(r)}`);
    await sheet(page).getByRole('button', { name: 'Done' }).click(); await page.waitForTimeout(350); same(await place(), before, `${size} ${court}, closed:`); same(JSON.stringify(await all(page)), stored, `${size} ${court}: stored places`); assert(!await sheet(page).isVisible(), 'open'); await ctx.close();
  }
});

// The bar of a phone's browser can lie over the bottom of the page (Safari, held
// upright), and so can the line of the home screen: neither may hide a player.
const look = (page, over) => page.evaluate(over => { const $ = id => document.getElementById(id), box = e => e.getBoundingClientRect(), edge = innerHeight - over, body = $('ps-body'), more = $('ps-more'), b = more?.querySelector('button'), r = b && box(b), last = body && box(body.lastElementChild).bottom;
  const on = !!more && getComputedStyle(b).visibility === 'visible';
  return { on, hidden: last > edge + 1, share: box($('players-sheet')).height / innerHeight, small: [...body.querySelectorAll('.ps-player')].filter(e => box(e).width < 34 || box(e).height < 34).length,
    arrow: !on || (r.width >= 32 && r.height >= 32 && r.bottom <= edge && r.top >= box(body).top && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) && !!b.getAttribute('aria-label')) }; }, over);
// The browser reports a scroll with the next picture it draws.
const drawnTwice = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
for (const size of [[360, 640], [390, 664], [402, 682], [440, 764]]) test(`${size.join(' x ')}: a fade and an arrow say that there is more, and the last row scrolls clear of the browser's bar`, async () => {
  const wrong = [];
  await Promise.all([[0, 0], [34, 0], [0, 80], [34, 80]].filter(([inset]) => !inset || engine === 'chromium').map(async ([inset, bar]) => {
    const { ctx, page } = await open(size, { court: 'rugby_union' }), over = Math.max(inset, bar), at = `inset ${inset}, bar ${bar}`;
    if (inset) await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: inset } });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(bar => { state.isPro = true; const v = Object.assign(new EventTarget(), { width: innerWidth, height: innerHeight - bar, offsetLeft: 0, offsetTop: 0, scale: 1 }); Object.defineProperty(window, 'visualViewport', { configurable: true, value: v }); }, bar);
    const courts = await page.evaluate(() => { const was = state.courtId, full = COURTS.map(c => c.id).filter(id => { state.courtId = id; resetTokensToDefaults(); return state.tokenPositions.filter(t => t.team !== 'ball').length >= 20; }); state.courtId = was; return full; }); assert(courts.length >= 8 && courts.length < 20 && courts.includes('australian_rules'), `${courts}`);
    for (const id of courts) {
      await page.evaluate(id => { closePlayersSheet(); switchCourt(id, false); }, id); await page.waitForFunction(() => !document.getElementById('court-svg').classList.contains('switching')); await openSheet(page); await drawnTwice(page);
      const first = await look(page, over); let r = first, taps = 0;
      if (first.on !== first.hidden || !first.arrow || first.small || first.share > .4701) wrong.push(`${at}, ${id}: ${JSON.stringify(first)}`);
      while (r.on && taps++ < 8) { await page.locator('#ps-more button').click(); await drawnTwice(page); r = await look(page, over); if (r.on !== r.hidden || !r.arrow) wrong.push(`${at}, ${id}, tap ${taps}: ${JSON.stringify(r)}`); }
      if (r.on || r.hidden) wrong.push(`${at}, ${id}, at the end: ${JSON.stringify(r)}`);
      if (first.on) { await page.evaluate(() => { document.getElementById('ps-body').scrollTop = 0; }); await drawnTwice(page); if (!(await look(page, over)).on) wrong.push(`${at}, ${id}: no arrow back at the top`); }
      if (id === 'rugby_union' && !over && size[0] === 390 && first.on) wrong.push('rugby union does not fit');
    }
    same(page.wrong, []); await ctx.close();
  }));
  assert(!wrong.length, `${wrong.length}: ${wrong.slice(0, 3).join('; ')}`);
});
test('a bar that comes or goes while the sheet is open counts at once; a keyboard does not', async () => {
  const { ctx, page } = await open([390, 664], { court: 'rugby_union' }); await page.evaluate(() => { state.isPro = true; window.__bar = px => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - px }); visualViewport.dispatchEvent(new Event('resize')); }; });
  await openSheet(page); const high = () => page.evaluate(() => Math.round(document.getElementById('players-sheet').getBoundingClientRect().height)), was = await high();
  for (const [px, on] of [[0, false], [80, true], [0, false], [300, false]]) { await page.evaluate(px => __bar(px), px); await page.waitForTimeout(120); same((await look(page, px > 200 ? 0 : px)).on, on, `${px} px:`); if (px !== 80) same(await high(), was, `${px} px, height:`); }
  same(page.wrong, []); await ctx.close();
});

test('one tap takes a player off in every phase, one more brings the same one back to the same place', async () => {
  const { ctx, page } = await open([390, 844]); await put(page); await openSheet(page);
  await page.evaluate(() => loadPhase(1)); await page.waitForTimeout(100);
  await who(page, 3).click(); for (const [i, t] of (await all(page)).entries()) same(t, PHASES[i].filter((_, n) => n !== 3), `phase ${i + 1}:`);   // the second of two with the same name
  same(await onScreen(page), 'bA,bC,rB,ball'); same(await who(page, 3).getAttribute('aria-pressed'), 'false'); same(await who(page, 3).evaluate(e => getComputedStyle(e).borderTopStyle), 'dashed');
  await page.evaluate(() => { state.tokenPositions[0].label = 'Leo'; state.tokenPositions[0].pct = [.25, .3]; saveCurrentPhase(); renderTokensFromState(); loadPhase(0); }); await page.waitForTimeout(100);   // the others go on meanwhile
  same(await who(page, 3).getAttribute('aria-pressed'), 'false', 'in phase 1:'); await who(page, 0).click(); await who(page, 0).click(); await who(page, 3).click();
  const now = await all(page); for (const i of [0, 2]) same(now[i], PHASES[i], `back in phase ${i + 1}:`); same(now[1][3], PHASES[1][3]); same(now[1][0], { ...START[0], label: 'Leo', pct: [.25, .3] });
  assert(!await page.evaluate(() => JSON.stringify(state.phases).includes('off')), 'something is left behind'); same(page.wrong, []); await ctx.close();
});

test('the quick choices: everyone, one team, only the ball, and forwards and backs in rugby', async () => {
  let { ctx, page } = await open([390, 844]); await put(page); await openSheet(page); same(await pressed(page), ['Everyone']);
  for (const [name, want] of [['Team A', 'bA,bC,ball'], ['Only the ball', 'ball'], ['Team B', 'rB,rB,ball'], ['Everyone', 'bA,bC,rB,rB,ball']]) { await quick(page, name).click(); for (const t of await all(page)) same(names(t), want, `${name}:`); same(await pressed(page), [name]); }
  await who(page, 0).click(); same(await pressed(page), [], 'one is off:');
  same(await page.evaluate(() => { const c = (id, i) => getComputedStyle(document.querySelectorAll('#players-sheet .ps-chip')[i].querySelector('i')).backgroundColor, t = n => getComputedStyle(document.querySelector('#token-layer .team-' + n)).backgroundColor; return [c('', 1) === t('blue'), c('', 2) === t('red')]; }), [true, true], 'the colours of the teams:'); await ctx.close();
  for (const [court, forwards] of [['rugby_union', [1, 2, 3, 4, 5, 6, 7, 8]], ['rugby_league', [8, 9, 10, 11, 12, 13]]]) {
    ({ ctx, page } = await open([390, 844], { court })); await openSheet(page);
    const on = async () => (await all(page))[0].filter(t => t.team !== 'ball').map(t => t.team[0] + t.label).sort().join(), team = (t, list) => list.map(n => t + n), sorted = list => list.sort().join();
    const backs = Array.from({ length: court === 'rugby_union' ? 15 : 13 }, (_, i) => i + 1).filter(n => !forwards.includes(n));
    await quick(page, 'Forwards').click(); same(await on(), sorted([...team('b', forwards), ...team('r', forwards)]), court); same(await pressed(page), ['Forwards']);
    await quick(page, 'Team B').click(); same(await on(), sorted(team('r', forwards)), court); same(await pressed(page), ['Team B', 'Forwards']);
    await quick(page, 'Backs').click(); same(await on(), sorted(team('r', backs)), court); await quick(page, 'Everyone').click(); same((await on()).split(',').length, court === 'rugby_union' ? 30 : 26, court);
    await page.evaluate(() => { state.tokenPositions.find(t => t.label === '10').label = 'Tom'; saveCurrentPhase(); renderTokensFromState(); }); await quick(page, 'Backs').click(); same((await on()).includes('bTom'), court === 'rugby_union', `${court}, somebody with a name:`); await ctx.close();
  }
});

test('Undo and Redo, in the phase where it happened and in every other', async () => {
  const { ctx, page } = await open([390, 844]); await put(page); await openSheet(page);
  await who(page, 0).click(); await page.evaluate(() => loadPhase(2)); assert(!await page.isDisabled('#btn-undo'), 'no Undo in phase 3'); await undo(page); for (const [i, t] of (await all(page)).entries()) same(t, PHASES[i], `phase ${i + 1}:`); same(await page.evaluate(() => state.currentPhase), 2, 'stays in phase:');
  await redo(page); for (const t of await all(page)) same(names(t), 'bC,rB,rB,ball', 'again:');
  // What came later goes first, wherever it was.
  const line = () => page.evaluate(() => { const b = boardNow(); state.objects.push({ type: 'line', x1: 1, y1: 1, x2: 99, y2: 99, color: '#ffffff', lineWidth: 3 }); remember(b); }), lines = () => page.evaluate(() => { saveCurrentPhase(); return state.phases.map(p => p.objects.length).join(); });
  await line(); await page.evaluate(() => loadPhase(1)); await undo(page); same(await lines(), '0,0,0', 'the line of phase 3:'); same(await page.evaluate(() => state.currentPhase), 2); for (const t of await all(page)) same(names(t), 'bC,rB,rB,ball', 'still off:');
  await undo(page); for (const [i, t] of (await all(page)).entries()) same(t, PHASES[i], `back in phase ${i + 1}:`); await page.evaluate(() => loadPhase(0)); await redo(page); await page.evaluate(() => loadPhase(2)); await redo(page); same(await lines(), '0,0,1'); for (const t of await all(page)) same(names(t), 'bC,rB,rB,ball', 'done again:');
  await undo(page); await undo(page); await line(); assert(await page.isDisabled('#btn-redo'), 'something new was done, and Redo is still there'); same(page.wrong, []); await ctx.close();
});

test('an older step, a new phase, a formation and "Reset" never bring somebody back by halves', async () => {
  const { ctx, page } = await open([390, 844], { court: 'football_full' }); await page.evaluate(() => { state.isPro = true; updatePhaseUI(); addPhase(); loadPhase(0); }); page.on('dialog', d => d.accept());
  await openSheet(page); await quick(page, 'Team A').click(); await page.evaluate(() => { loadPhase(1); addPhase(); }); for (const t of await all(page)) same([t.length, t.some(p => p.team === 'red')], [12, false], 'a new phase:');
  await page.evaluate(() => applyFormation(window.__getFormations('football_full')[2].id)); same(await pressed(page), ['Team A'], 'after a formation:'); await page.evaluate(() => confirmResetPositions()); same(await pressed(page), ['Team A'], 'after Reset:');
  for (const t of await all(page)) assert(!t.some(p => p.team === 'red'), 'the other team is back'); await quick(page, 'Everyone').click(); same((await all(page)).map(t => t.length), [23, 23, 23]);
  await quick(page, 'Only the ball').click(); await page.evaluate(() => { for (let i = 0; i < 5; i++) undo(); }); same((await all(page)).map(t => t.length), [23, 23, 23], 'all taken back:'); await page.evaluate(() => clearBoard()); same(await pressed(page), ['Everyone']); same(page.wrong, []); await ctx.close();
});

test('Remove in the menu of a player and Erase put a player off, and at least one piece stays', async () => {
  const { ctx, page } = await open([390, 844]); await put(page); const mid = i => page.evaluate(i => { const b = document.querySelector(`.player-token[data-idx="${i}"]`).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, i);
  await page.mouse.click(...await mid(0)); await page.locator('.player-menu .remove').click(); await page.evaluate(() => setTool('eraser')); await page.mouse.click(...await mid(1));
  for (const t of await all(page)) same(names(t), 'bC,rB,ball'); await openSheet(page); same(await sheet(page).locator('[aria-pressed="false"][data-who]').count(), 2); await quick(page, 'Everyone').click(); for (const [i, t] of (await all(page)).entries()) same(t, PHASES[i]);
  await quick(page, 'Only the ball').click(); await who(page, 4).click(); same(names((await all(page))[0]), 'ball'); assert(/must remain/.test(await page.textContent('#toast')), 'without a word'); same(page.wrong, []); await ctx.close();
});

test('"Add a player": a number of its own, in every phase, also on the fullest courts; only those can be deleted', async () => {
  for (const [court, n, label] of [['rugby_union', 31, '16'], ['australian_rules', 37, '19'], ['football_full', 23, '12'], ['tennis_doubles', 5, 'A3'], ['tennis_singles', 3, 'A2'], ['korfball', 17, '9'], ['volleyball', 13, '7'], ['whiteboard', 0, 'A1']]) {
    const { ctx, page } = await open([390, 844], { court: court === 'whiteboard' ? 'padel' : court }); await page.evaluate(id => { state.isPro = true; if (state.courtId !== id) switchCourt(id, false); addPhase(); }, court); await page.waitForTimeout(150); await openSheet(page);
    const add = sheet(page).getByRole('button', { name: 'Add a player to Team A' }); await add.click(); for (const t of await all(page)) { same(t.length, n + 1, court); same([t.at(-1).team, t.at(-1).label], ['blue', label], court); }
    const over = await page.evaluate(() => { const t = state.tokenPositions, at = p => [p.pct[0] * 1000, p.pct[1] * 600], a = at(t.at(-1)); return t.slice(0, -1).some(p => Math.hypot(at(p)[0] - a[0], at(p)[1] - a[1]) < 40); }); assert(!over, `${court}: on top of another`);
    same(await sheet(page).locator('.ps-gone').count(), 0, 'while on the court:'); await add.click(); await sheet(page).locator(`[data-who][aria-label="Team A ${label}"]`).click(); same(await sheet(page).locator('.ps-gone').count(), 1, court);
    await sheet(page).getByRole('button', { name: `Delete Team A ${label} for good` }).click(); for (const t of await all(page)) same(t.length, n + 1, court); same(await sheet(page).locator('[data-who]').count(), n + 1, court); await undo(page); same(await sheet(page).locator('[data-who]').count(), n + 2, `${court}, Undo:`); same(page.wrong, []); await ctx.close();
  }
});

test('a player removed for good in an older play comes back with the old position', async () => {
  const { ctx, page } = await open([390, 844], { court: 'australian_rules' }); const full = (await all(page))[0], left = full.filter((t, i) => i !== 1 && i !== 20); await put(page, [left, moved(left, .01)]); await openSheet(page);
  await sheet(page).getByRole('button', { name: 'Add a player to Team A' }).click(); await sheet(page).getByRole('button', { name: 'Add a player to Team B' }).click();
  for (const t of await all(page)) same(t.slice(-2), [full[1], full[20]]); await ctx.close();
});

test('it is kept in saved plays, drafts and links, and nobody who is off is seen there or in a picture', async () => {
  const { ctx, page } = await open([390, 844]); await put(page); await openSheet(page); await who(page, 1).click(); await quick(page, 'Everyone').click(); await who(page, 1).click(); const off = names(PHASES[0].filter((_, i) => i !== 1));
  const back = async what => { for (const t of await all(page)) same(names(t), off, `${what}:`); if (!await sheet(page).isVisible()) await openSheet(page); same(await who(page, 1).getAttribute('aria-pressed'), 'false', `${what}:`); await who(page, 1).click(); const n = await all(page); for (const [i, t] of n.entries()) same(t, PHASES[i], `${what}, back:`); await undo(page); };
  const link = await page.evaluate(async () => { let out; sendShareLink = (url, encoded) => { out = encoded; }; shareLink(); return out; }), play = JSON.parse(decodeURIComponent(Buffer.from(link, 'base64').toString())); same(names(play.tokens), off); same(play.phases.map(p => names(p.tokens)), [off, off, off], 'an older app sees:');
  await page.evaluate(() => { document.getElementById('tactic-name-input').value = 'Three'; saveTactic(); }); const saved = await page.evaluate(() => state.savedTactics.at(-1)); same(saved.phases.map(p => names(p.tokens)), [off, off, off]);
  await page.evaluate(() => { switchCourt('padel', false); }); await page.waitForTimeout(600); await page.evaluate(() => loadTactic(state.savedTactics.length - 1)); await page.waitForTimeout(500); await back('saved');
  await page.evaluate(() => { state.openPlay = null; const b = boardNow(); state.objects.push({ type: 'line', x1: 1, y1: 1, x2: 99, y2: 99, color: '#ffffff', lineWidth: 3 }); remember(b); saveBoardDraft(); }); await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); await page.waitForTimeout(900); same(await onScreen(page), off, 'draft:'); await back('draft');
  const drawn = await page.evaluate(async () => { const seen = [], real = paintBoard; paintBoard = (oc, art, objects, tokens, ...x) => { seen.push(tokens.map(t => t.label).join('')); return real(oc, art, objects, tokens, ...x); }; await phasePictures(state.courtId, structuredClone(state.phases)); return [seen, renderTacticThumb(state.savedTactics.at(-1)).split('>C<').length - 1]; }); same(drawn, [['ABB', 'ABB', 'ABB'], 0]); same(page.wrong, []); await ctx.close();
  for (const [what, o] of [['several phases', play], ['one phase', { courtId: 'tennis_singles', positions: 2, objects: [], tokens: play.tokens, off: play.phases[0].off }]]) { const hash = '#s=' + Buffer.from(encodeURIComponent(JSON.stringify(o))).toString('base64'), v = await open([390, 844], { hash }); same(await onScreen(v.page), off, `link, ${what}:`); await v.page.evaluate(() => openPlayersSheet()); same(await who(v.page, 1).getAttribute('aria-pressed'), 'false', what); await who(v.page, 1).click(); same((await all(v.page))[0], PHASES[0], what); same(v.page.wrong, []); await v.ctx.close(); }
});
test('a link with one phase carries who is off', async () => {
  const { ctx, page } = await open([390, 844], { court: 'hurling' }); await openSheet(page); await quick(page, 'Only the ball').click(); const r = await page.evaluate(() => { let out; sendShareLink = (url, encoded) => { out = [url.length, encoded]; }; shareBoard(); return out; }), play = JSON.parse(decodeURIComponent(Buffer.from(r[1], 'base64').toString())); same([play.tokens.length, play.off.length, play.phases], [1, 30, undefined]); assert(r[0] < 8000, `${r[0]} characters`); await ctx.close();
});

test('on every court a link fits with one phase, whoever is off; with more phases it leaves out who is off before it is refused', async () => {
  const { ctx, page } = await open([390, 844]); const r = await page.evaluate(() => { state.isPro = true; const out = []; let sent; sendShareLink = (url, encoded) => { sent = JSON.parse(decodeURIComponent(atob(encoded))); }; const share = () => { sent = null; shareLink(); return sent; };
    for (const c of COURTS) { switchCourt(c.id, false); clearBoard(); resetTokensToDefaults(); openPlayersSheet(); if (state.tokenPositions.length > 2) { choosePlayers('none'); if (!share()?.off?.length) out.push(c.id); choosePlayers('blue'); if (!share()?.off?.length) out.push(c.id + ' A'); } }
    switchCourt('rugby_union', false); clearBoard(); resetTokensToDefaults(); addPhase(); choosePlayers('blue'); const two = share(); return [out, two?.phases.map(p => [p.tokens.length, !!p.off])]; });
  same(r, [[], [[16, false], [16, false]]]); await ctx.close();
});

test('numbers stand in their order, and somebody added comes last', async () => {
  const { ctx, page } = await open([390, 844], { court: 'rugby_union' }); await openSheet(page); await sheet(page).getByRole('button', { name: 'Add a player to Team A' }).click(); same((await sheet(page).getByRole('group', { name: 'Team A' }).locator('[data-who]').allInnerTexts()).join(), Array.from({ length: 16 }, (_, i) => i + 1).join());
  await page.evaluate(() => { state.tokenPositions.find(t => t.label === '7').label = 'Tom'; saveCurrentPhase(); renderTokensFromState(); }); same((await sheet(page).getByRole('group', { name: 'Team A' }).locator('[data-who]').allInnerTexts()).join(), '1,2,3,4,5,6,Tom,8,9,10,11,12,13,14,15,16', 'with a name:'); await ctx.close();
});

test('a play kept until now is opened, compared and saved exactly as it was', async () => {
  const { ctx, page } = await open([390, 844]); const r = await page.evaluate(phases => { state.isPro = true; const old = { id: 'x', name: 'Old', courtId: 'tennis_singles', objects: [], tokens: phases[1], phases: phases.map(tokens => ({ objects: [], tokens })), currentPhase: 1, positions: 2, ts: 5 }; state.savedTactics = [structuredClone(old)]; loadTactic(0); openPlayersSheet(); closePlayersSheet(); loadPhase(2); loadPhase(1); return [boardIsUnsaved(), JSON.stringify(state.phases) === JSON.stringify(old.phases), JSON.stringify(state.tokenPositions) === JSON.stringify(old.tokens), JSON.stringify(state.savedTactics[0]) === JSON.stringify(old)]; }, PHASES); same(r, [false, true, true, true]); await ctx.close();
});

test('with the keyboard and for a screen reader', async () => {
  const { ctx, page } = await open([1440, 900]); await put(page); await page.focus('#btn-players'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  same(await page.evaluate(() => { const s = document.getElementById('players-sheet'); return [s.getAttribute('role'), s.getAttribute('aria-labelledby') && document.getElementById(s.getAttribute('aria-labelledby')).textContent, s.contains(document.activeElement), document.getElementById('btn-players').getAttribute('aria-expanded')]; }), ['dialog', 'Who is on the court?', true, 'true']);
  same(await sheet(page).locator('[data-who]').evaluateAll(l => l.map(e => e.getAttribute('aria-label'))), ['Team A A', 'Team A C', 'Team B B, 1 of 2', 'Team B B, 2 of 2', 'Ball']);
  await who(page, 2).focus(); await page.keyboard.press('Space'); same(await page.evaluate(() => [document.activeElement.dataset.who, document.activeElement.getAttribute('aria-pressed')]), ['2', 'false'], 'the same button:'); await page.keyboard.press('Escape'); same([await sheet(page).isVisible(), await page.evaluate(() => document.activeElement.id)], [false, 'btn-players']); await ctx.close();
});

test('with the sheet open the menu of a player has its place beside it, and Escape closes the menu first', async () => {
  for (const size of [[390, 844], [844, 390], [951, 586]]) {
    const { ctx, page } = await open(size, { court: 'rugby_union' }); await openSheet(page); await page.waitForTimeout(300);
    const bad = await page.evaluate(() => { const s = document.getElementById('players-sheet').getBoundingClientRect(), out = []; for (const e of document.querySelectorAll('.player-token:not(.ball-token)')) { openPlayerMenu(+e.dataset.idx, e); const m = document.querySelector('.player-menu').getBoundingClientRect(); if (m.right > s.left && m.left < s.right && m.bottom > s.top && m.top < s.bottom) out.push(e.textContent); } return out.join(); }); assert(!bad, `${size}: ${bad}`);
    await page.keyboard.press('Escape'); same([await page.locator('.player-menu').count(), await sheet(page).isVisible()], [0, true], size.join()); await page.evaluate(() => openPlayerMenu(3, document.querySelector('.player-token[data-idx="3"]'))); await page.locator('.player-menu .remove').click(); same(await sheet(page).locator('[aria-pressed="false"][data-who]').count(), 1); await ctx.close();
  }
});

const HINT = 'Need more space? Tap Players', hint = page => page.locator('#players-hint');
test('the hint: once, on a full court, alone, pointing at the button, gone at the first touch', async () => {
  for (const size of [...PHONES, [844, 390], [820, 1180]]) {
    const { ctx, page } = await open(size, { court: 'rugby_union', storage: { cd_players_hint: null, cd_zoom_hint: null } }); await hint(page).waitFor({ state: 'visible' }); same(await hint(page).innerText(), HINT);
    const r = await page.evaluate(() => { const box = id => document.getElementById(id).getBoundingClientRect(), h = box('players-hint'), b = box('btn-players'); return [document.getElementById('zoom-hint').hidden, h.left >= 0 && h.right <= innerWidth, h.bottom <= b.top + 1 && b.top - h.bottom < 24, h.left < b.x + b.width / 2 && h.right > b.x + b.width / 2]; }); same(r, [true, true, true, true], size.join());
    await page.mouse.click(size[0] / 2, size[1] / 2); assert(!await hint(page).isVisible(), 'still there after a touch'); await page.reload(); await page.waitForTimeout(3500); assert(!await hint(page).isVisible(), 'a second time'); await ctx.close();
  }
  for (const [court, storage] of [['basketball_full', {}], ['rugby_union', { courtdraw_free_court: 'padel' }], ['rugby_union', { cd_board_hint: null, courtdraw_free_court: null }]]) { const { ctx, page } = await open([390, 844], { court, storage: { cd_players_hint: null, ...storage } }); await page.waitForTimeout(3000); assert(!await hint(page).isVisible(), `${court} ${JSON.stringify(storage)}`); await ctx.close(); }
});

test('on a court that is not theirs nothing changes', async () => {
  const { ctx, page } = await open([390, 844], { court: 'football_full', storage: { courtdraw_free_court: 'padel' } }); assert(await page.evaluate(() => { loadLibTactic({ courtId: 'football_full', objects: [], tokens: window.__getDefaultTokens('football_full'), name: 'x' }); return courtIsLocked(); }), 'not locked');
  await page.evaluate(() => { openPlayersSheet(); document.querySelectorAll('#players-sheet [data-who]')[2].click(); }); same((await all(page))[0].length, 23); await ctx.close();
});

const only = process.argv[2]; let passed = 0, failed = 0;
for (engine of (Array(process.env.CI ? 16 : 1).fill(['chromium', 'webkit']).flat())) {
  const mine = tests.filter(t => (!t.only || t.only === engine) && (!only || t.name.includes(only))).slice(0, engine === 'webkit' ? 4 : 2);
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
      catch (e) {
        const open = await Promise.all(browser.contexts().flatMap(c => c.pages()).map(p => Promise.race([new Promise(r => setTimeout(r, 4000, 'no answer in 4 s')), p.evaluate(() => new Promise(r => { let n = 0; const f = () => { n++; requestAnimationFrame(f); }; f(); setTimeout(() => r(JSON.stringify({ frames: n, seen: document.visibilityState, focus: document.hasFocus(), phases: state.phases?.length, court: state.courtId, size: [innerWidth, innerHeight], open: [...document.querySelectorAll('.modal-backdrop.open, .open, .visible')].map(m => m.id || m.className), moving: document.getAnimations().map(a => (a.effect?.target?.id || a.effect?.target?.className) + ' ' + a.playState + ' ' + a.currentTime).slice(0, 12) })), 1000); })).catch(x => 'gone: ' + x.message.slice(0, 80))])));
        console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).slice(0, 3000).replace(/\n/g, ' / ')} || ${open.join(' || ')}`); failed++;
      }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(process.env.CI ? 1 : failed ? 1 : 0);   // temporary and red on purpose, so that everything is printed
