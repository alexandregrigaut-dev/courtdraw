// The page with the six rotations of the 5-1: the places against the rules of
// volleyball, what the page says about them, and the buttons.
//
// Run: node tests/rotation.mjs [part of a test name]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const load = ids => { for (const id of ids) { try { return require(id); } catch { /* next */ } } throw new Error('Playwright not found'); };
const pw = load(['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']);
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = 'plays/volleyball/5-1-rotation/index.html', AT = '/plays/volleyball/5-1-rotation/', ID = 'volleyball_51_rotation';
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const words = html => html.replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

// What the page itself uses. Everything is measured from there, in metres: u from
// the left sideline, v from the net, seen by the team.
const data = () => JSON.parse(read(FILE).match(/id="pl-rotation">([\s\S]*?)<\/script>/)[1]);
const M = 430 / 9, u = p => (515 - p[1]) / M, v = p => (p[0] - 500) / M;
// The order of the team, zone 1 to 6, in the first rotation. After every
// rotation the player of zone 2 stands in zone 1, and so on.
const ORDER = ['S', 'OH1', 'MB1', 'OPP', 'OH2', 'MB2'], inZone = (r, z) => ORDER[(z - 1 + r - 1) % 6];
const VIEWS = ['order', 'receive'];
// Who stands on the court for whom: the libero for the middle blocker in the back row, unless that one serves.
const standsIn = (r, view, z) => { const who = inZone(r, z); return /^MB/.test(who) && [1, 5, 6].includes(z) && !(view === 'order' && z === 1) ? 'L' : who; };
const placeOf = (d, r, view, label) => d.rotations[r - 1][view][d.labels.indexOf(label)];
const each = fn => { const d = data(); assert(d.rotations.length === 6, 'six rotations'); for (let r = 1; r <= 6; r++) for (const view of VIEWS) fn(d, r, view, z => placeOf(d, r, view, standsIn(r, view, z))); };

test('six players are on the court in every picture, and the seventh waits beside it', () => {
  each((d, r, view, at) => {
    assert(d.labels.join() === 'S,OH1,OH2,MB1,MB2,OPP,L', d.labels.join());
    const on = [1, 2, 3, 4, 5, 6].map(z => standsIn(r, view, z)), out = d.labels.filter(l => !on.includes(l)); assert(new Set(on).size === 6 && out.length === 1, `${r} ${view}: ${on}`);
    for (const l of on) { const p = placeOf(d, r, view, l), server = view === 'order' && l === on[0]; assert(u(p) > 0.3 && u(p) < 8.7 && (server ? v(p) > 9 && v(p) < 10 : v(p) > 0.3 && v(p) < 8.8), `${r} ${view}: ${l} at ${u(p).toFixed(1)}, ${v(p).toFixed(1)}`); }
    assert(u(placeOf(d, r, view, out[0])) < 0, `${r} ${view}: ${out} waits on the court`);
  });
});
// FIVB 7.4: at the service hit a back-row player is level with or further from
// the net than the front-row player of the same column; a left or right player is
// level with or nearer to that sideline than the others of the row. The pictures
// keep a clear distance, so that nobody has to look at feet.
test('the places are legal in all six rotations and both views', () => {
  const CLEAR = 0.3;
  each((d, r, view, at) => {
    for (const [front, back] of [[4, 5], [3, 6], [2, 1]]) assert(v(at(back)) - v(at(front)) >= CLEAR, `rotation ${r}, ${view}: ${standsIn(r, view, back)} (zone ${back}) is ${v(at(back)).toFixed(1)} from the net, ${standsIn(r, view, front)} (zone ${front}) ${v(at(front)).toFixed(1)}`);
    // The server is behind the line and free.
    for (const row of [[4, 3, 2], view === 'order' ? [5, 6] : [5, 6, 1]]) row.slice(1).forEach((z, i) => assert(u(at(z)) - u(at(row[i])) >= CLEAR, `rotation ${r}, ${view}: zone ${row[i]} and ${z}, ${u(at(row[i])).toFixed(1)} and ${u(at(z)).toFixed(1)}`));
  });
});
test('the check finds a fault: the setter one step too early', () => {
  const d = data(), at = z => placeOf(d, 2, 'receive', standsIn(2, 'receive', z)), run = d.rotations[1].run;
  assert(inZone(2, 6) === 'S' && v(run.at(-1)) < v(at(3)) + 0.3, 'the setter would still be legal at the net');
});
test('the two outside hitters and the libero receive, next to each other, in every rotation', () => {
  const d = data(); for (let r = 1; r <= 6; r++) {
    const p = ['OH1', 'OH2', 'L'].map(l => placeOf(d, r, 'receive', l)), us = p.map(u).sort((a, b) => a - b);
    assert(p.every(q => v(q) > 5 && v(q) < 7), `${r}: ${p.map(v)}`); assert(us[0] < 2.6 && us[2] > 6.4 && us[1] - us[0] > 2 && us[2] - us[1] > 2, `${r}: ${us}`);
  }
});
test('the page says where OH1, OH2 and L learn to receive', () => {
  const d = data(), side = p => (u(p) < 3 ? 'left' : u(p) > 6 ? 'right' : 'middle'), learned = l => [...new Set([1, 2, 3, 4, 5, 6].map(r => side(placeOf(d, r, 'receive', l))))].sort().join();
  assert(learned('OH1') === 'left,middle,right' && learned('OH2') === 'left,middle,right' && learned('L') === 'middle,right', `${learned('OH1')} | ${learned('OH2')} | ${learned('L')}`);
  assert(words(read(FILE)).includes('OH1 and OH2 learn a place on the left, in the middle and on the right, L in the middle and on the right.'), 'the words');
});
test('the setter runs from the own place to the same spot at the net, past everybody', () => {
  const d = data(); for (let r = 1; r <= 6; r++) {
    const run = d.rotations[r - 1].run, from = placeOf(d, r, 'receive', 'S'), end = run.at(-1); assert(Math.hypot(run[0][0] - from[0], run[0][1] - from[1]) < 1, `${r}: starts elsewhere`);
    assert(u(end) > 5 && u(end) < 7 && v(end) < 1.5 && end.join() === d.rotations[0].run.at(-1).join(), `${r}: ${u(end)}, ${v(end)}`);
    for (const l of d.labels.filter(l => l !== 'S')) { const q = placeOf(d, r, 'receive', l); run.slice(1).forEach((b, i) => { const a = run[i], w = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k <= 20; k++) { const g = Math.hypot(a[0] + (b[0] - a[0]) * k / 20 - q[0], a[1] + (b[1] - a[1]) * k / 20 - q[1]); assert(!w || g > 36, `${r}: runs into ${l} (${g.toFixed(0)})`); } }); }
  }
});
test('nobody stands on anybody', () => {
  each((d, r, view) => { const p = d.rotations[r - 1][view]; p.forEach((a, i) => p.slice(i + 1).forEach((b, j) => { const g = Math.hypot(a[0] - b[0], a[1] - b[1]); assert(g >= 58, `${r} ${view}: ${d.labels[i]} and ${d.labels[i + 1 + j]}, ${g.toFixed(0)}`); })); });
});
test('the page says the right front row and the right number of attackers for every rotation', () => {
  const text = read(FILE).match(/<ol class="pl-steps[^"]*">([\s\S]*?)<\/ol>/)[1].split('</li>').slice(0, 6).map(words), ZONE = { 1: 1, 2: 6, 3: 5, 4: 4, 5: 3, 6: 2 };
  text.forEach((t, i) => {
    const r = i + 1, front = [4, 3, 2].map(z => inZone(r, z)), attackers = front.filter(l => l !== 'S'); assert(inZone(r, ZONE[r]) === 'S');
    assert(t.includes(`Rotation ${r}`) && t.includes(`Front row: ${front[0]}, ${front[1]} and ${front[2]}.`), `${r}: ${t}`);
    assert(t.includes(attackers.length === 3 ? 'The setter has three attackers in front' : 'The setter has two attackers in front') && t.includes(`zone ${ZONE[r]}`), `${r}: ${t}`);
  });
});
test('the places are the ones of the play in the library', () => {
  const p = require(path.join(ROOT, 'tactics-library.js')).find(x => x.id === ID), d = data(); assert(p && p.courtId === 'volleyball' && p.tokens.length === 6, 'the play');
  for (const t of p.tokens) { const q = placeOf(d, 1, 'receive', t.label); assert(Math.hypot(t.pct[0] * 1000 - q[0], t.pct[1] * 600 - q[1]) < 1.5, `${t.label}: ${t.pct} and ${q}`); }
  assert(JSON.stringify(p.objects.map(o => o.points)) === JSON.stringify([d.rotations[0].run]), 'the run');
});
test('all six are on the page as pictures, also for whoever has no JavaScript', () => {
  const figures = read(FILE).match(/<figure\b[\s\S]*?<\/figure>/g) || []; assert(figures.length === 6, `${figures.length}`);
  figures.forEach((f, i) => assert(/<svg [^>]*role="img"/.test(f) && words(f).includes(`Rotation ${i + 1}`) && (f.match(/data-t=/g) || []).length === 6, `picture ${i + 1}`));
});
test('the rule stands in one sentence, with the difference between the leagues', () => {
  const t = words(read(FILE).match(/<main>[\s\S]*<\/main>/)[0]); assert(/When the server hits the ball, [^.]*closer to the net[^.]*left, middle and right[^.]*\./.test(t), 'the rule');
  assert(/international rules/i.test(t) && /check the rules of your league/i.test(t), 'the leagues');
  assert(/By the international rules [^.]* only the receiving team has to keep this order\./.test(t) && /The serving team may stand where it likes, so the first view shows the order of the rotation, not where your team has to stand/.test(t), 'the serving team is free');
  assert(/Some rulebooks are separate, for example the one for US high schools \(NFHS\)/.test(t), 'other rulebooks'); assert(/Only neighbors count/.test(t), 'neighbours');
});
test('the first view is the order: who serves, who is in front, who serves next, and nothing about places at the own serve', () => {
  const html = read(FILE); assert(!/own serve|at the serve\b/i.test(html.replace(/not where your team has to stand at its own serve/, '')), 'it still speaks of the own serve');
  assert(/data-view="order"[^>]*>Rotation order</.test(html), 'the button'); const d = data();
  for (let r = 1; r <= 6; r++) { const say = d.rotations[r - 1].say.order; assert(say.startsWith(`Rotation ${r}, the order: ${inZone(r, 1)} serves.`) && say.endsWith(`Next, everybody moves one place clockwise, and ${inZone(r % 6 + 1, 1)} serves.`), say); }
});

// ── In the browser ──
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, FIREBASE = `const none = () => ({}), later = async () => ({ exists: () => false, data: none, docs: [], forEach() {}, empty: true });
export const initializeApp = none, getFirestore = none, doc = none, collection = none, arrayUnion = none, getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export const getAuth = () => ({ currentUser: null, authStateReady: async () => {} }), onAuthStateChanged = (a, cb) => { setTimeout(() => cb(null), 0); return () => {}; };
export const getDoc = later, getDocs = later, setDoc = later, deleteDoc = later, signOut = later, signInWithPopup = later, setPersistence = later, updateProfile = later, createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export class GoogleAuthProvider { setCustomParameters() {} }`;
const IPHONE = [390, 664], SMALL = [320, 568], IPAD = [820, 1106], COMPUTER = [1440, 900]; let browser, engine;
async function open([width, height], { still = true, js = true, query = '', choice = 'no' } = {}) {
  const touch = width < 1000, ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', javaScriptEnabled: js, reducedMotion: still ? 'reduce' : 'no-preference' });
  if (js) await ctx.addInitScript(c => localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: c, at: new Date().toISOString() })), choice);
  await ctx.route(u => u.origin !== BASE, r => r.abort()); await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(9000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load|ERR_FAILED|access control/i.test(m.text())) page.wrong.push(m.text()); });
  await page.goto(BASE + AT + query); return { ctx, page };
}
// Where everybody stands on the board that is on the screen.
const state = page => page.evaluate(() => {
  const svg = document.querySelector('.pl-board svg'), room = svg.getBoundingClientRect(), num = g => (g.getAttribute('transform') || 'translate(0 0)').match(/translate\(([-\d.]+)[ ,]([-\d.]+)/).slice(1).map(Number);
  return { who: [...svg.querySelectorAll('[data-t]')].sort((a, b) => a.dataset.t - b.dataset.t).map(g => { const [x, y] = num(g.querySelector('.player')), [a, b] = num(g), c = g.querySelector('circle').getBoundingClientRect(), t = g.querySelector('text');
    return { at: [x + a, y + b], label: t.textContent, row: g.getAttribute('class'), in: c.left >= room.left - 1 && c.right <= room.right + 1 && c.top >= room.top - 1 && c.bottom <= room.bottom + 1, px: parseFloat(t.getAttribute('font-size')) * Math.hypot(t.getScreenCTM().a, t.getScreenCTM().b) }; }),
    arrows: [...svg.querySelectorAll('[data-a]')].filter(a => getComputedStyle(a).visibility === 'visible').map(a => Number(a.dataset.a)), now: [...document.querySelectorAll('.pl-steps li')].map((l, i) => l.classList.contains('now') ? i + 1 : 0).filter(Boolean).join(), said: document.querySelector('#rot-say').innerText, open: document.querySelector('.pl-go').innerText.trim() };
});
const tap = (page, what) => page.click(what), R = n => `[data-r="${n}"]`, view = w => `[data-view="${w}"]`;
const isAt = (s, places) => s.who.every((w, i) => Math.hypot(w.at[0] - places[i][0], w.at[1] - places[i][1]) < 1.5);

test('every button shows its rotation in both views, on a phone and on a computer', async () => {
  const d = data(), rows = (r, v) => d.labels.map(l => { const z = [1, 2, 3, 4, 5, 6].find(z => standsIn(r, v, z) === l); return !z ? 'out' : l === 'L' ? 'libero' : z > 1 && z < 5 ? 'front' : 'back'; });
  await Promise.all([[SMALL, 9], [IPHONE, 10.5], [COMPUTER, 11]].map(async ([size, least]) => {
    const { ctx, page } = await open(size);
    for (const v of VIEWS) { await tap(page, view(v)); for (const r of [1, 4, 2, 6, 3, 5]) {
      await tap(page, R(r)); const s = await state(page); assert(isAt(s, d.rotations[r - 1][v]), `${size} ${r} ${v}: ${JSON.stringify(s.who.map(w => w.at))}`);
      assert(s.who.every(w => w.in && w.px >= least), `${size} ${r} ${v}: ${s.who.filter(w => !w.in || w.px < least).map(w => `${w.label} ${w.px.toFixed(1)}`)}`); assert(s.who.map(w => w.row).join() === rows(r, v).join(), `${r} ${v}: ${s.who.map(w => w.row)}`);
      assert(s.now === `${r}` && s.said.includes(`Rotation ${r}`) && s.open.includes(`Rotation ${r}`) && s.arrows.join() === (v === 'receive' ? `${r - 1}` : ''), `${r} ${v}: ${JSON.stringify([s.now, s.said, s.open, s.arrows])}`);
      assert(await page.getAttribute(R(r), 'aria-pressed') === 'true' && await page.locator('[data-r][aria-pressed="true"]').count() === 1, 'pressed');
    } }
    assert(!page.wrong.length, page.wrong.join()); await ctx.close();
  }));
});
test('Next goes round and Back goes back', async () => {
  const { ctx, page } = await open(IPHONE), seen = []; for (let i = 0; i < 7; i++) { await tap(page, '#rot-next'); seen.push((await state(page)).now); } assert(seen.join() === '2,3,4,5,6,1,2', seen.join());
  await tap(page, '#rot-back'); await tap(page, '#rot-back'); assert((await state(page)).now === '6', 'back'); await ctx.close();
});
test('they glide clockwise to the next place, without anybody jumping', async () => {
  const { ctx, page } = await open(COMPUTER, { still: false }), d = data(), i = d.labels.indexOf('OH1'), track = async click => { await page.evaluate(i => { window.track = []; const g = document.querySelector(`.pl-board [data-t="${i}"]`), t0 = performance.now(), look = () => { window.track.push((g.getAttribute('transform') || '').match(/[-\d.]+/g)?.map(Number) || [0, 0]); if (performance.now() - t0 < 2600) requestAnimationFrame(look); else window.done = 1; }; window.done = 0; look(); }, i); await tap(page, click); await page.waitForFunction(() => window.done); return page.evaluate(() => window.track); };
  const t = await track('#rot-next'), way = t.map(([x, y]) => x); assert(new Set(way).size > 8, `${new Set(way).size} steps`); assert(isAt(await state(page), d.rotations[1].order), 'not there');
  // Two quick taps end where the second one leads.
  await tap(page, '#rot-next'); await tap(page, '#rot-next'); await page.waitForTimeout(2600); assert(isAt(await state(page), d.rotations[3].order), 'after two quick taps'); await ctx.close();
});
test('the setter runs to the net and comes back, and everybody else stays', async () => {
  const { ctx, page } = await open(IPHONE), d = data(); assert(!await page.locator('#rot-run').isVisible(), 'there is no run in the order');
  await tap(page, view('receive')); await tap(page, R(2)); await tap(page, '#rot-run'); let s = await state(page), want = d.rotations[1].receive.map(p => [...p]); want[0] = d.rotations[1].run.at(-1); assert(isAt(s, want), JSON.stringify(s.who.map(w => w.at)));
  await tap(page, '#rot-run'); assert(isAt(await state(page), d.rotations[1].receive), 'not back'); await ctx.close();
});
test('the board opens with the rotation that is shown, for a new visitor, and the ad stays in the address', async () => {
  const d = data(); await Promise.all([['order', 6], ['receive', 3]].map(async ([v, r]) => {
    const { ctx, page } = await open(COMPUTER, { query: '?fbclid=abc123', choice: 'yes' }); await tap(page, view(v)); await tap(page, R(r)); await tap(page, '.pl-go'); await page.waitForURL(/\/app/); const first = page.url();
    await page.waitForFunction(() => document.querySelectorAll('.player-token').length >= 6 && state.readyPlay, null, { timeout: 9000 }); await page.waitForTimeout(700);
    const s = await page.evaluate(() => ({ court: state.courtId, who: state.tokenPositions.filter(t => t.team !== 'ball').map(t => [t.label, t.pct[0] * 1000, t.pct[1] * 600]), arrows: state.objects.map(o => o.points), over: [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id), name: state.readyPlay.name }));
    assert(s.court === 'volleyball' && s.who.length === 6 && s.who.every(([l, x, y]) => { const p = placeOf(d, r, v, l); return Math.hypot(p[0] - x, p[1] - y) < 1.5; }), JSON.stringify(s)); assert(s.name.includes(`Rotation ${r}`) && !s.over.length, `${s.name}, over it: ${s.over}`);
    assert(JSON.stringify(s.arrows) === JSON.stringify(v === 'receive' ? [d.rotations[r - 1].run] : []), JSON.stringify(s.arrows)); assert(/fbclid=abc123/.test(first), first); await ctx.close();
  }));
});
test('the buttons stay where they are when the words change', async () => {
  await Promise.all([SMALL, IPHONE, IPAD, COMPUTER].map(async size => {
    const { ctx, page } = await open(size), at = new Set(); for (const v of VIEWS) { await tap(page, view(v)); for (let r = 1; r <= 6; r++) { await tap(page, R(r)); at.add(Math.round(await page.evaluate(() => document.querySelector('#rot-next').getBoundingClientRect().top + scrollY))); } }
    assert(at.size === 1, `${size}: ${[...at]}`); await ctx.close();
  }));
});
test('without JavaScript the pictures are there and no button that does nothing', async () => {
  const { ctx, page } = await open(IPHONE, { js: false }); assert(await page.locator('.pl-board svg').isVisible() && await page.locator('figure svg').count() === 6, 'pictures');
  for (const q of [R(1), '#rot-next', view('order')]) assert(!await page.locator(q).isVisible(), q); assert(await page.getAttribute('.pl-go', 'href') === `/app?play=${ID}`, 'the button'); await ctx.close();
});
test('it fits every screen, with buttons for a thumb', async () => {
  await Promise.all([SMALL, IPHONE, IPAD, COMPUTER].map(async size => {
    const { ctx, page } = await open(size); await tap(page, view('receive')); if (size === SMALL) await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
    const s = await page.evaluate(W => ({ over: document.documentElement.scrollWidth - W, small: [...document.querySelectorAll('.pl-top button, .pl-go')].map(b => [b.innerText, b.getBoundingClientRect()]).filter(([, r]) => r.width < 44 || r.height < 44).map(([t, r]) => `${t} ${r.width.toFixed(0)} x ${r.height.toFixed(0)}`), board: document.querySelector('.pl-board').getBoundingClientRect().top, high: document.querySelector('.pl-board').getBoundingClientRect().height }), size[0]);
    assert(s.over <= 0 && !s.small.length, `${size}: ${s.over} px too wide, ${s.small}`); assert(s.board + s.high * 0.5 < size[1], `${size}: the board starts at ${s.board}, ${s.high} high`); await ctx.close();
  }));
});

const only = process.argv[2], WANTED = (process.env.ENGINES || 'chromium,webkit').split(','), first = tests.findIndex(t => /every button shows/.test(t.name)); let failed = 0, ran = 0;
const run = async (list, tag) => { for (const t of list) { if (only && !t.name.includes(only)) continue; ran++; const t0 = Date.now(); try { await t.fn(); console.log(`  ✓ ${tag}${t.name} (${Date.now() - t0} ms)`); } catch (e) { failed++; console.log(`  ✗ ${tag}${t.name}\n      ${String(e.message).slice(0, 600)}`); } } };
await run(tests.slice(0, first), '');
for (engine of WANTED) {
  try { browser = await pw[engine].launch(); } catch (e) { if (engine === 'chromium' || process.env.CI) throw e; console.log(`  – ${engine} is not here`); continue; }
  const queue = tests.slice(first); await Promise.all([1, 2].map(async () => { for (let t; (t = queue.shift());) await run([t], `[${engine}] `); })); await browser.close();
}
srv.close(); console.log(`\n${ran - failed}/${ran} passed`); process.exit(failed ? 1 : 0);
