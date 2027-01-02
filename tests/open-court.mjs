// A link that names a court opens it at once, for somebody who was never here
// too. And what the library says and shows in the app.
//
// The real pages in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/open-court.mjs [part of a test name]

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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
// What the server sends: the plays of coaches.
const COACH = { id: 'coach-play', name: 'By a coach', authorName: 'coach_anna', sport: 'Table Tennis', courtId: 'table_tennis', objects: [], phases: [], currentPhase: 0, saveCount: 0,
  tokens: [{ team: 'blue', label: 'QB', pct: [0.4, 0.5] }, { team: 'ball', label: '', pct: [0.5, 0.5] }] };
const PLAYS = [COACH];

let browser;
const SIZES = { phone: { width: 390, height: 760 }, 'phone sideways': { width: 760, height: 390 }, computer: { width: 1280, height: 760 } };
const ANSWERED = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }) };
async function open(address, size, storage = {}) {
  const phone = size !== 'computer', ctx = await browser.newContext({ viewport: SIZES[size], screen: SIZES[size], hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { pwa_banner_dismissed: '1', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: PLAYS, total: PLAYS.length }) }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const go = async to => {
    await page.goto(BASE + to);
    await page.waitForFunction(() => document.querySelector('.player-token'));
    await page.evaluate(() => { window.said = []; const t = showToast; showToast = (m, ...x) => { said.push(m); t(m, ...x); }; });
  };
  await go(address);
  return { ctx, page, go };
}
const seen = page => page.evaluate(() => ({ court: state.courtId, free: state.freeCourt || '', drawn: state.objects.length, said: said.join(' | '), row: document.getElementById('board-strip').hidden ? '' : [...document.getElementById('board-strip').children].map(c => c.textContent).join(' '),
  over: [...document.querySelectorAll('.modal-backdrop.open, #community-library-modal.open')].map(e => e.id).join() }));

for (const size of ['phone', 'computer']) test(`${size}: ?court= opens that court at once, with the cookie question still open, and the first drawing makes it theirs`, async () => {
  for (const [court, storage] of [['basketball_half', {}], ['ice_hockey', { cd_welcomed: '1' }]]) {
    const { ctx, page } = await open(`/courtdraw-app.html?court=${court}`, size, storage);
    await page.waitForSelector('#pc-bar');
    await page.waitForTimeout(1500);
    let b = await seen(page);
    assert(b.court === court && !b.over && !b.free, `${court}: opened ${b.court}, under "${b.over}", free court "${b.free}"`);
    await page.evaluate(() => setTool('arrow'));
    const box = await page.locator('#drawing-canvas').boundingBox(), xy = (x, y) => [box.x + box.width * x, box.y + box.height * y];
    await page.mouse.move(...xy(.42, .42)); await page.mouse.down(); await page.mouse.move(...xy(.58, .55), { steps: 5 }); await page.mouse.up();
    await page.waitForTimeout(1000);
    b = await seen(page);
    assert(b.drawn === 1 && b.free === court && /yours, free\..*Share Save$/i.test(b.row), `${court}: ${b.drawn} drawn, free court '${b.free}', said '${b.row}'`);
    await ctx.close();
  }
});

test('?court= with a name that is no court starts as usual', async () => {
  for (const [storage, over] of [[{}, 'modal-welcome'], [{ cd_welcomed: '1' }, 'modal-court-picker']]) {
    const { ctx, page } = await open('/app?court=quidditch', 'phone', storage);
    await page.waitForTimeout(1500);
    const b = await seen(page);
    assert(b.over === over, `under "${b.over}"`);
    await ctx.close();
  }
});

test('opening a play says what it is; the word about Pro waits for the third play, and not on the first visit', async () => {
  const PRO = /Publish your own/;
  const { ctx, page, go } = await open('/app?play=basketball_give_and_go', 'phone', ANSWERED);
  const openPlay = async id => { await page.evaluate(i => openPlayById(i), id); await page.waitForTimeout(1300); };
  // Said before go() listens: a play of ours opens together with the board.
  const first = await page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; });
  assert(/Loaded: Give and Go/.test(first), `said "${first}"`);
  for (const id of ['padel_bandeja', 'icehockey_umbrella', 'football_give_and_go'].map(i => LIBRARY.some(p => p.id === i) ? i : LIBRARY[0].id)) await openPlay(id);
  assert(!PRO.test((await seen(page)).said), 'on the first visit');
  await page.evaluate(() => sessionStorage.clear());   // a new visit
  await go('/app');
  await openPlay('football_give_and_go');
  assert(PRO.test((await seen(page)).said), `the next visit said "${(await seen(page)).said}"`);
  await ctx.close();
});

for (const size of ['phone', 'computer']) test(`${size}: a card in the library shows the board and says what the play is`, async () => {
  const { ctx, page } = await open('/app', size, { ...ANSWERED, cd_welcomed: '1', courtdraw_free_court: 'padel' });
  await page.evaluate(() => { openCommunityLibrary(); commLibState.sport = 'Football'; renderCommunityGrid(); });
  const card = page.locator('.comm-card', { hasText: 'Give-and-Go' }).first(), play = LIBRARY.find(p => p.id === 'football_give_and_go');
  await card.waitFor();
  const at = await card.evaluate(e => { const r = q => { const b = e.querySelector(q)?.getBoundingClientRect(); return b && [b.x, b.y, b.width, b.height]; }; const d = e.querySelector('.comm-card-desc');
    return { pic: r('.comm-card-thumb svg'), name: r('.comm-card-name'), desc: r('.comm-card-desc'), text: d?.textContent, line: d && parseFloat(getComputedStyle(d).lineHeight) }; });
  assert(at.pic && at.pic[2] > 60, `no board: ${JSON.stringify(at)}`);
  if (size === 'phone') assert(Math.abs(at.pic[2] - 110) < 6 && at.pic[0] + at.pic[2] <= at.name[0] && Math.abs(at.pic[2] / at.pic[3] - 5 / 3) < .05, `the board is not beside the name: ${JSON.stringify(at)}`);
  assert(at.text === play.description && at.desc[1] >= at.name[1] + at.name[3] - 1 && at.desc[3] <= at.line * 2 + 1, `the words: ${JSON.stringify(at)}`);
  await ctx.close();
});

for (const size of ['phone', 'phone sideways']) test(`${size}: a message covers no player and no cookie question, and takes no touch`, async () => {
  for (const storage of [{}, ANSWERED]) {
    const { ctx, page } = await open('/app?court=football_full', size, { ...storage, cd_welcomed: '1', courtdraw_free_court: 'football_full' });
    await page.waitForTimeout(700);
    await page.evaluate(() => { showToast('\u{1F381} Your Football court is yours — free, forever. Want all 38 sports? Upgrade anytime.', 9000); });
    await page.waitForTimeout(400);
    const hit = await page.evaluate(() => { const t = document.getElementById('toast').getBoundingClientRect();
      return { t: [t.x, t.y, t.right, t.bottom].map(Math.round), over: [...document.querySelectorAll('.player-token')].map(e => e.getBoundingClientRect()).filter(b => b.x < t.right && b.right > t.x && b.y < t.bottom && b.bottom > t.y).length, touch: getComputedStyle(document.getElementById('toast')).pointerEvents,
        asked: document.getElementById('pc-bar')?.getBoundingClientRect().bottom ?? null }; });
    assert((hit.asked !== null) === (storage !== ANSWERED), 'the cookie question: ' + hit.asked);
    assert(hit.asked === null || hit.t[1] >= hit.asked, `over the cookie question: ${JSON.stringify(hit)}`);
    assert(!hit.over && hit.t[0] >= 0 && hit.t[1] >= 0 && hit.touch === 'none', JSON.stringify(hit));
    await ctx.close();
  }
});

// ── Basketball and football: half and full court are one free court ─────────
const PAIRS = [['basketball_half', 'basketball_full'], ['football_half', 'football_full']], WAYS = PAIRS.flatMap(([a, b]) => [[a, b], [b, a]]);
const theirs = court => ({ ...ANSWERED, cd_welcomed: '1', courtdraw_free_court: court, courtdraw_matchday_dismissed: '1' });   // an old device: only the one name is stored
const paywall = page => page.evaluate(() => document.getElementById('modal-paywall').classList.contains('open') && document.getElementById('paywall-hero-title').textContent);
const drawLine = async page => {
  await page.evaluate(() => setTool('arrow'));
  const box = await page.locator('#drawing-canvas').boundingBox(), n = await page.evaluate(() => state.objects.length);
  await page.mouse.move(box.x + box.width * .42, box.y + box.height * .42); await page.mouse.down(); await page.mouse.move(box.x + box.width * .58, box.y + box.height * .55, { steps: 5 }); await page.mouse.up();
  return (await page.evaluate(() => state.objects.length)) - n;
};
const cards = page => page.evaluate(() => { openCourtPicker(); return [...document.querySelectorAll('#court-grid-container .court-card')].map(c => ({ name: c.querySelector('.court-card-name').textContent, free: !!c.querySelector('.free-pill'), locked: c.classList.contains('locked') || !!c.querySelector('.court-lock-overlay') })); });
const nameOf = (page, id) => page.evaluate(i => COURTS.find(c => c.id === i).name, id);

test('half and full court: whoever has one of the two opens, draws on, saves and shares the other', async () => {
  for (const [own, other] of WAYS) {
    const { ctx, page } = await open('/app', 'computer', theirs(own)), at = `${own} -> ${other}: `;
    const list = await cards(page), pair = [await nameOf(page, own), await nameOf(page, other)];
    assert(list.filter(c => c.free).map(c => c.name).sort().join() === [...pair].sort().join(), at + 'free in the list: ' + list.filter(c => c.free).map(c => c.name));
    assert(list.filter(c => !c.locked).length === 3, at + 'open in the list: ' + list.filter(c => !c.locked).map(c => c.name));   // and the whiteboard
    await page.locator('.court-card', { hasText: pair[1] }).click(); await page.waitForTimeout(500);
    assert(await page.evaluate(() => state.courtId) === other && !await paywall(page), at + `on ${await page.evaluate(() => state.courtId)}, "${await paywall(page)}"`);
    assert(await drawLine(page) === 1, at + 'nothing drawn: ' + await paywall(page));
    const token = await page.locator('.player-token').first().boundingBox();
    await page.mouse.move(token.x + token.width / 2, token.y + token.height / 2); await page.mouse.down(); await page.mouse.move(token.x + 40, token.y + 30, { steps: 4 }); await page.mouse.up();
    assert(!await paywall(page), at + 'a player: ' + await paywall(page));
    const done = await page.evaluate(async () => { document.getElementById('tactic-name-input').value = 'Mine'; saveTactic(); let sent = 0; sendShareLink = () => { sent++; }; shareBoard(); clearBoard();
      return { saved: state.savedTactics.map(t => t.courtId).join(), sent, court: state.courtId, own: localStorage.getItem('courtdraw_free_court') }; });
    assert(done.saved === other && done.sent === 1 && done.court === other && done.own === own && !await paywall(page), at + JSON.stringify(done));
    await ctx.close();
  }
});

test('half and full court: a link to the other court and a play on it can be used', async () => {
  for (const [own, other, play] of [['basketball_full', 'basketball_half', 'basketball_give_and_go'], ['football_full', 'football_half', 'football_give_and_go'], ['football_half', 'football_full', 'football_overlap_left']]) {
    for (const address of [`/app?court=${other}`, `/app?play=${play}`]) {
      const { ctx, page } = await open(address, 'phone', theirs(own)); await page.waitForTimeout(1200);
      assert(await page.evaluate(() => state.courtId) === other, `${address}: on ${await page.evaluate(() => state.courtId)}`);
      assert(await drawLine(page) === 1 && !await paywall(page), `${own}, ${address}: "${await paywall(page)}"`);
      await ctx.close();
    }
  }
});

test('half and full court: every other sport stays one court', async () => {
  for (const [own, not] of [['basketball_half', ['football_half', 'futsal']], ['football_full', ['futsal', 'futsal_mini', 'basketball_full', 'beach_soccer']], ['futsal', ['futsal_mini', 'football_full', 'football_half']], ['tennis_singles', ['tennis_doubles', 'basketball_half']]]) {
    const { ctx, page } = await open('/app', 'computer', theirs(own)), list = await cards(page);
    for (const id of not) {
      const name = await nameOf(page, id), card = list.find(c => c.name === name); assert(card.locked && !card.free, `${own}: ${id} is open`);
      await page.evaluate(() => { closeModal('modal-paywall'); openCourtPicker(); }); await page.locator('.court-card', { hasText: name }).first().click();
      const says = await paywall(page), two = /^(basketball|football)_/.test(own);
      assert(says && await page.evaluate(() => state.courtId) === own, `${own}: ${id} opened`);
      const why = await page.textContent('#paywall-reason'); assert(says === `Draw on the ${name.replace(/ \((.*)\)/, ' $1').replace(/ \/ [^ ]+/, '')} Court`, says);
      assert((two ? /^(Basketball|Football) stays yours, free\. Pro opens / : /^(Futsal|Tennis Singles) stays yours, free\. Pro opens /).test(why), why);
    }
    await page.evaluate(id => { closeModal('modal-paywall'); closeModal('modal-court-picker'); switchCourt(id, false); }, not[0]); await page.waitForTimeout(400);
    assert(await drawLine(page) === 0 && await paywall(page), `${own}: drew on ${not[0]}`);
    await ctx.close();
  }
});

test('half and full court: the first drawing gives both and says so, and the list says it before', async () => {
  const LINE = 'Basketball and football: half and full court.';
  for (const [court, words] of [['basketball_half', /^Yours, free\. Make it move:/], ['padel', /^Yours, free\. Make it move:/]]) {
    const { ctx, page } = await open(`/app?court=${court}`, 'phone', { ...ANSWERED, cd_welcomed: '1' });
    await cards(page); assert((await page.locator('#court-grid-container').textContent()).includes(LINE), 'the list does not say it'); await page.evaluate(() => closeModal('modal-court-picker'));
    await drawLine(page); await page.waitForTimeout(1000);
    const b = await seen(page); assert(b.free === court && words.test(b.row), `${court}: ${b.free}, "${b.row}"`);
    await ctx.close();
  }
});

test('half and full court: nothing changes for Pro', async () => {
  const { ctx, page } = await open('/app', 'computer', { ...theirs('basketball_half'), courtdraw_pro: '1' });
  await page.evaluate(() => { state.isPro = true; });
  const list = await cards(page); assert(list.length > 38 && !list.some(c => c.free || c.locked), JSON.stringify(list.filter(c => c.free || c.locked)));
  await page.locator('.court-card', { hasText: 'Futsal Mini' }).click(); await page.waitForTimeout(500);
  assert(await drawLine(page) === 1 && !await paywall(page), 'Pro is stopped'); await ctx.close();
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
