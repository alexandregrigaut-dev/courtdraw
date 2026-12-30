// The pages of single plays, /plays/<sport>/<play>/, and their list, /plays/:
// what stands on them, the play that moves, the links, and the way into the board.
//
// Run: node tests/plays.mjs [part of a test name]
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
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), there = f => fs.existsSync(path.join(ROOT, f));
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const LIBRARY = require(path.join(ROOT, 'tactics-library.js')), byId = id => LIBRARY.find(p => p.id === id);
const load = async () => ({ PAGES: require(path.join(ROOT, 'scripts/play-pages-data.js')).PLAY_PAGES, ...await import(path.join(ROOT, 'scripts/play-pages.mjs')) });
const { PAGES, movesOf } = await load().catch(e => ({ PAGES: [], movesOf: () => { throw e; }, why: e }));
const SITE = 'https://courtdraw.app', address = p => `/plays/${p.sport}/${p.slug}/`, file = p => `plays/${p.sport}/${p.slug}/index.html`;
const words = html => html.replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const mainOf = html => html.match(/<main>[\s\S]*<\/main>/)[0];
const all = (html, re) => [...html.matchAll(re)].map(m => m[1]);

const WANT = ['fieldhockey_penalty_corner', 'icehockey_umbrella', 'basketball_23_zone', 'basketball_pick_and_roll', 'basketball_horns', 'basketball_baseline_box',
  'amfootball_double_slants', 'rugby_line_speed', 'football_corner_near_post', 'tennis_doubles_poach'];

// ── What is written ──
test('the pages are about plays of the library, each once', () => {
  assert(PAGES.map(p => p.id).sort().join() === [...WANT].sort().join(), PAGES.map(p => p.id).join());
  assert(PAGES.every(p => byId(p.id)), 'a play that is not in the library');
  assert(new Set(PAGES.map(address)).size === PAGES.length && PAGES.every(p => /^[a-z0-9-]+$/.test(p.slug)), 'addresses');
});
test('every arrow of the play has its sentence, and no sentence is without a movement', () => {
  for (const p of PAGES) {
    const said = p.beats.flatMap(b => b.steps).flatMap(s => { assert(s.do.length && /^[A-Z0-9].*\.$/.test(s.say), `${p.id}: ${JSON.stringify(s)}`); return s.do.map(String); }), arrows = byId(p.id).objects;
    for (let i = 0; i < arrows.length; i++) {
      const times = said.filter(k => parseInt(k, 10) === i).sort().join();
      assert(times === `${i}` || (times === `${i}a,${i}b` && arrows[i].points.length > 2), `${p.id}: arrow ${i} is said "${times}"`);
    }
    assert(said.every(k => arrows[parseInt(k, 10)]), `${p.id}: a movement that is not drawn`);
  }
});
test('every page has its parts, and the lengths search engines show', () => {
  const seen = new Set();
  for (const p of PAGES) {
    assert(p.points.length >= 3 && p.points.length <= 4 && p.mistakes.length === 2 && p.mistakes.every(m => m.wrong && m.fix) && p.easier && p.harder && p.when && p.key, `${p.id}: a part is missing`);
    assert(p.related.length === 3 && new Set(p.related).size === 3 && p.related.every(id => byId(id) && id !== p.id && byId(id).sport === byId(p.id).sport), `${p.id}: related`);
    const html = read(file(p)), title = words(html.match(/<title>([^<]*)/)[1]).trim(), about = words(html.match(/name="description" content="([^"]*)"/)[1]).trim();
    assert(title.length < 60 && about.length < 155 && about.length > 70, `${p.id}: ${title.length} and ${about.length}`);
    for (const s of [title, about]) { assert(!seen.has(s), `twice: ${s}`); seen.add(s); }
    // The pages of the sports have these words for themselves.
    assert(!/tactics board|play ?board/i.test(`${title} ${about} ${html.match(/<h1[^>]*>([^<]*)/)[1]}`), `${p.id}: the words of the page of the sport`);
    assert([p.when, ...p.points, p.easier, p.harder, ...p.mistakes.flatMap(m => [m.wrong, m.fix]), ...p.beats.flatMap(b => b.steps.map(s => s.say))].every(s => words(html).includes(s)), `${p.id}: a text is not on the page`);
  }
});
test('American words for American sports, British words for the others', () => {
  const US = /^(basketball|american-football|ice-hockey)$/;
  for (const p of PAGES) {
    const text = JSON.stringify(p), wrong = US.test(p.sport) ? /\b(defence|centre|practise|colour|pitch)\b/i : /\b(defense|center|practice (the|a|against)|color)\b/i;
    assert(!wrong.test(text), `${p.id}: ${text.match(wrong)}`);
  }
});
test('no quote, no record, no number we made up', () => {
  for (const p of PAGES) { const t = JSON.stringify([p.when, p.points, p.mistakes, p.easier, p.harder, p.beats]); assert(!/[“”]|\d+ ?%|per cent|percent|\b(NBA|NFL|NHL|Premier League|World Cup|All Blacks|Olympic)/i.test(t), `${p.id}: ${t.match(/[“”]|\d+ ?%|per cent|percent/)}`); }
});
test('the files are what the script writes from the data', async () => {
  const { files } = await import(path.join(ROOT, 'scripts/sync-plays.mjs')), made = (await files(ROOT)).filter(([f]) => /^plays\/|^sitemap/.test(f));
  assert(made.length === PAGES.length + 2, `${made.length} files`);
  for (const [f, text] of made) assert(read(f) === text, `${f} is old: node scripts/sync-plays.mjs`);
  const onDisk = fs.readdirSync(path.join(ROOT, 'plays'), { recursive: true }).filter(f => /index\.html$/.test(f)).length;
  assert(onDisk === PAGES.length + 1, `${onDisk} pages on disk`);
});

// ── The head, the frame, the links ──
const every = () => [['plays/index.html', '/plays/'], ...PAGES.map(p => [file(p), address(p)])];
test('one H1, its own address, breadcrumbs, and the frame of the sport pages', () => {
  const model = read('field-hockey-tactics-board/index.html'), part = (h, re) => h.match(re)[0].replace(/href="[^"]*" class="btn btn-primary" style/, 'style');
  assert(every().length > 1, 'no pages');
  for (const [f, at] of every()) {
    const h = read(f);
    assert(all(h, /<(h1)\b/g).length === 1, `${f}: h1`);
    assert(all(h, /rel="canonical" href="([^"]*)"/g).join() === SITE + at && all(h, /og:url" content="([^"]*)"/g).join() === SITE + at, `${f}: address`);
    const crumbs = all(h, /ld\+json">([\s\S]*?)<\/script>/g).map(s => JSON.parse(s)).flatMap(d => d['@graph'] || [d]).find(d => d['@type'] === 'BreadcrumbList').itemListElement;
    assert(crumbs.length === (at === '/plays/' ? 2 : 3) && crumbs.every((c, i) => c.position === i + 1 && c.name) && crumbs.at(-1).item === SITE + at, `${f}: breadcrumbs`);
    for (const re of [/<nav>[\s\S]*?\n<\/nav>/, /<footer>[\s\S]*<\/footer>/]) assert(part(h, re) === part(model, re), `${f}: another ${re}`);
    assert(/<script src="\/src\/privacy-choice\.js"><\/script>/.test(h) && !/data-meta|noindex|fbq/.test(h), `${f}: consent`);
    assert(!/<h1[^>]*>[\s\S]*<h3[^>]*>[\s\S]*<h2/.test(mainOf(h).split('<h2')[0]), `${f}: order of headings`);
  }
});
test('every page has a share picture of its own play, in the right size', async () => {
  const { pictureOf } = await load(), names = new Set();
  for (const p of PAGES) {
    const h = read(file(p)), at = all(h, /og:image" content="([^"]*)"/g)[0], f = at.replace(`${SITE}/`, '');
    // The drawing is part of the name: a play that is changed needs a new picture.
    assert(f === pictureOf(p, byId(p.id)) && there(f), `${p.id}: ${f} (node scripts/play-pages.mjs --pictures)`); names.add(f);
    assert(h.includes(`twitter:image" content="${at}"`), `${p.id}: twitter`);
    const b = fs.readFileSync(path.join(ROOT, f)); let i = 2; while (![0xc0, 0xc2].includes(b[i + 1])) i += 2 + b.readUInt16BE(i + 2);
    assert(b.readUInt16BE(i + 5) === 630 && b.readUInt16BE(i + 7) === 1200 && b.length < 120000, `${p.id}: ${b.readUInt16BE(i + 7)} x ${b.readUInt16BE(i + 5)}, ${b.length}`);
  }
  assert(names.size === PAGES.length && fs.readdirSync(path.join(ROOT, 'assets/plays/share')).length === PAGES.length, 'a picture twice, or an old one left');
});
test('every link leads somewhere', () => {
  for (const [f] of every()) for (const href of all(read(f), /href="(\/[^"#]*)/g)) {
    const [at, query = ''] = href.split('?');
    if (at === '/app' || at === '/courtdraw-app.html') { const id = (query.match(/^play=(.*)/) || [])[1], court = (query.match(/^court=(.*)/) || [])[1]; assert(!query || (id ? byId(id) : read('courtdraw-app.html').includes(`id:'${court}'`) || read('src/court-svgs.js').includes(court)), `${f}: ${href}`); continue; }
    const old = at.match(/^\/play\/(.+)/);
    if (old) { assert(byId(old[1]) && !WANT.includes(old[1]), `${f}: ${href}`); continue; }
    assert(there(at.slice(1) + (at.endsWith('/') ? 'index.html' : '')) || there(`${at.slice(1)}.html`), `${f}: ${href} is not there`);
  }
});
test('the page leads to its sport, to three other plays, and once into the board', () => {
  for (const p of PAGES) {
    const m = mainOf(read(file(p)));
    assert(all(m, /href="\/app([^"]*)"/g).join() === `?play=${p.id}`, `${p.id}: ${all(m, /href="\/app([^"]*)"/g)}`);
    assert(m.includes(`href="/${p.sport}-tactics-board/"`), `${p.id}: sport`);
    for (const id of p.related) { const own = PAGES.find(x => x.id === id); assert(m.includes(`href="${own ? address(own) : `/play/${id}`}"`), `${p.id}: ${id}`); }
    assert(words(m).includes('Free, no account needed'), `${p.id}: free`);
  }
});
test('the sitemap has every page with its date', () => {
  const map = read('sitemap.xml'), entries = Object.fromEntries([...map.matchAll(/<loc>([^<]*)<\/loc>\s*<lastmod>([^<]*)/g)].map(m => [m[1], m[2]]));
  for (const [f, at] of every()) assert(/^2026-12-\d\d$|^20(2[7-9]|3\d)-\d\d-\d\d$/.test(entries[SITE + at]), `${f}: ${entries[SITE + at]}`);
  const locs = all(map, /<loc>([^<]*)/g); assert(new Set(locs).size === locs.length, 'an address twice');
});
test('the pages are linked: from the list, the page of the sport and the guides that fit', () => {
  const list = read('plays/index.html');
  for (const p of PAGES) {
    assert(list.includes(`href="${address(p)}"`), `${p.id}: not in the list`);
    const sport = mainOf(read(`${p.sport}-tactics-board/index.html`)); assert(sport.includes(`href="${address(p)}"`) && !sport.includes(`href="/play/${p.id}"`), `${p.id}: page of the sport`);
  }
  assert(read('guides/tennis-drill-diagrams-for-coaches/index.html').includes('href="/plays/tennis/poaching-in-doubles/"'), 'tennis guide');
  for (const g of ['how-to-build-a-reusable-coaching-play-library', 'coaching-a-sport-you-have-never-played']) assert(read(`guides/${g}/index.html`).includes('href="/plays/"'), g);
});

// ── The movement, as numbers ──
test('every run starts at its player and every ball where the ball is', () => {
  for (const p of PAGES) {
    const play = byId(p.id), moves = movesOf(p, play), at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]), near = (a, b, d) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= d;
    let ball = moves.ball;
    assert(at.some(t => near(t, ball, 40)), `${p.id}: nobody has the ball at the start`);
    for (const b of moves.beats) {
      for (const [t, points] of b.run) { assert(near(at[t], points[0], 6), `${p.id}: ${play.tokens[t].label} jumps from ${at[t]} to ${points[0]}`); }
      if (b.ball) assert(near(ball, b.ball[0], 6), `${p.id}: the ball jumps from ${ball} to ${b.ball[0]}`);
      for (const [t, points] of b.run) at[t] = points.at(-1);
      ball = b.ball ? b.ball.at(-1) : ball;
      assert(b.ms >= 700 && b.ms <= 2400, `${p.id}: ${b.ms} ms`);
    }
    const last = {}; play.objects.forEach(o => { if (o.type === 'dashed-arrow') last[o.points.at(-1)] = 1; });
    assert(Object.keys(last).filter(k => at.some(t => near(t, k.split(',').map(Number), 2))).length >= play.objects.filter(o => o.type === 'dashed-arrow').length - (p.id === 'basketball_pick_and_roll' || p.id === 'basketball_horns' ? 1 : 0), `${p.id}: somebody does not arrive`);
  }
});

test('the ball always lies beside the player who has it, not beside an opponent', () => {
  for (const p of PAGES) {
    const play = byId(p.id), m = movesOf(p, play), at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]); let ball = m.ball, held = 1;
    for (const b of [{ run: [] }, ...m.beats]) {
      for (const [t, points] of b.run) at[t] = points.at(-1);
      if (b.ball) { ball = b.ball.at(-1); held = b.held[1]; } if (!held) continue;
      const shown = [ball[0] + m.beside[0], ball[1] + m.beside[1]], order = at.map((a, t) => [Math.hypot(a[0] - shown[0], a[1] - shown[1]), play.tokens[t]]).sort((a, b) => a[0] - b[0]);
      const owner = at.map((a, t) => [Math.hypot(a[0] - ball[0], a[1] - ball[1]), play.tokens[t]]).sort((a, b) => a[0] - b[0])[0][1];
      const foe = order.find(([, t]) => t.team !== owner.team); assert(!foe || foe[0] > 34, `${p.id}: the ball of ${owner.label} lies on ${foe && foe[1].label} (${foe && foe[0].toFixed(0)})`);
    }
  }
});

// ── In the browser ──
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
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
const IPHONE = [390, 664], ANDROID = [412, 780], IPAD = [820, 1106], COMPUTER = [1440, 900], SMALL = [320, 568];
let browser, engine;
async function open([width, height], at, { choice = 'no', js = true, still = false } = {}) {
  const touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', javaScriptEnabled: js, reducedMotion: still ? 'reduce' : 'no-preference' });
  if (js && choice) await ctx.addInitScript(c => localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: c, at: new Date().toISOString() })), choice);
  const asked = [];
  await ctx.route(u => u.origin !== BASE, r => { asked.push(r.request().url()); return r.abort(); });
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(9000); page.wrong = [];
  page.on('pageerror', e => page.wrong.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|due to access control/i.test(m.text())) page.wrong.push(m.text()); });
  await page.goto(BASE + at, { waitUntil: 'load' });
  return { ctx, page, asked };
}
// Where everybody stands now, in the drawing that is on the screen.
const now = page => page.evaluate(() => {
  const svg = [...document.querySelectorAll('.pl-board svg')].find(s => s.getClientRects().length && getComputedStyle(s).display !== 'none');
  const shift = g => { const m = (g.getAttribute('transform') || '').match(/translate\(([-\d.]+)[ ,]([-\d.]+)/); return m ? [Number(m[1]), Number(m[2])] : [0, 0]; }, ball = svg.querySelector('[data-ball]');
  return { who: [...svg.querySelectorAll('[data-t]')].map(shift), ball: ball && getComputedStyle(ball).visibility === 'visible' ? shift(ball) : null, step: [...document.querySelectorAll('.pl-steps li')].map((li, i) => (li.classList.contains('now') ? i : -1)).filter(i => i >= 0).join(),
    faint: [...svg.querySelectorAll('[data-a]')].filter(a => Number(getComputedStyle(a).opacity) < 0.9).length, button: document.querySelector('#pl-play').innerText.trim() };
});
const moved = s => s.who.filter(([x, y]) => Math.abs(x) + Math.abs(y) > 1).length;
const ended = page => page.waitForFunction(() => /again/i.test(document.querySelector('#pl-play').innerText), null, { timeout: 20000 });
const endOf = p => { const play = byId(p.id), at = play.tokens.map(() => [0, 0]); for (const b of movesOf(p, play).beats) for (const [t, pts] of b.run) at[t] = [pts.at(-1)[0] - play.tokens[t].pct[0] * 1000, pts.at(-1)[1] - play.tokens[t].pct[1] * 600]; return at; };

test('the play starts by itself, runs to its end and stops there, on every page', async () => {
  await Promise.all(PAGES.map(async (p, i) => {
    const { ctx, page } = await open([COMPUTER, IPHONE, IPAD, ANDROID][i % 4], address(p));
    await page.waitForFunction(() => document.querySelector('.pl-steps li.now')); await ended(page); await page.waitForTimeout(400);
    const s = await now(page), want = endOf(p);
    assert(s.who.every(([x, y], t) => Math.hypot(x - want[t][0], y - want[t][1]) < 1.5), `${p.id}: ${JSON.stringify(s.who)} instead of ${JSON.stringify(want)}`);
    assert(s.ball && s.faint === 0 && !page.wrong.length, `${p.id}: ball ${s.ball}, faint ${s.faint}, ${page.wrong}`); await ctx.close();
  }));
});
test('it waits until it can be seen', async () => {
  const p = PAGES[0], { ctx, page } = await open([390, 300], '/plays/'); await page.close();
  const q = await ctx.newPage(); await q.addInitScript(() => addEventListener('DOMContentLoaded', () => { const d = document.createElement('div'); d.id = 'room'; d.style.height = '2500px'; document.querySelector('main').prepend(d); }));
  await q.goto(BASE + address(p)); await q.waitForTimeout(900); assert(moved(await now(q)) === 0 && !(await now(q)).step, 'it moves where nobody sees it');
  await q.locator('.pl-board').scrollIntoViewIfNeeded(); await q.waitForFunction(() => document.querySelector('.pl-steps li.now')); await ctx.close();
});
test('Pause stops it, Play goes on, Step goes one step at a time', async () => {
  const p = PAGES.find(x => x.id === 'basketball_pick_and_roll'), { ctx, page } = await open(COMPUTER, address(p)), press = id => page.click(id);
  await page.waitForFunction(() => document.querySelector('.pl-steps li.now')); await press('#pl-play');
  const a = await now(page); await page.waitForTimeout(500); const b = await now(page);
  assert(/^Play$/.test(a.button) && JSON.stringify(a.who) === JSON.stringify(b.who), `it goes on: ${a.button}`);
  await press('#pl-play'); await page.waitForTimeout(500); const c = await now(page); assert(/Pause/.test(c.button) && JSON.stringify(c.who) !== JSON.stringify(b.who), 'it does not go on'); await ended(page);
  // After the end the first step comes again, then one after the other.
  let n = 0, s; for (const x of p.beats) {
    const want = x.steps.map(() => n++).join(); await press('#pl-step'); s = await now(page); assert(s.step === want, `${s.step} instead of ${want}`);
    for (let old = ''; old !== JSON.stringify(s.who) + s.ball; await page.waitForTimeout(150)) { old = JSON.stringify(s.who) + s.ball; await page.waitForTimeout(150); s = await now(page); }
    assert(s.step === want, `after the step: ${s.step}`);
  }
  assert(s.who.every(([x, y], t) => Math.hypot(x - endOf(p)[t][0], y - endOf(p)[t][1]) < 1.5), 'not at the end after the last step'); await ctx.close();
});
test('two quick taps on Step are two steps', async () => {
  const p = PAGES.find(x => x.id === 'basketball_horns'), { ctx, page } = await open(COMPUTER, address(p), { still: true });
  await page.click('#pl-step'); await page.click('#pl-step'); const s = await now(page); assert(s.step === '1' && moved(s) === 2, JSON.stringify(s)); await ctx.close();
});
test('who asked for less motion sees a picture that stays, and steps without gliding', async () => {
  const p = PAGES[0], { ctx, page } = await open(IPHONE, address(p), { still: true }); await page.waitForTimeout(800);
  let s = await now(page); assert(moved(s) === 0 && !s.step && s.faint === 0, 'it moves'); await page.click('#pl-step'); await page.click('#pl-step'); await page.waitForTimeout(60); s = await now(page); assert(moved(s) > 0, 'no step'); await ctx.close();
});
test('without JavaScript the whole play is there, and no button that does nothing', async () => {
  for (const size of [IPHONE, COMPUTER]) {
    const { ctx, page } = await open(size, address(PAGES[0]), { js: false }), box = await page.locator('.pl-board svg:visible').boundingBox();
    assert(box.width > 250 && box.height > 200 && !await page.locator('#pl-play').isVisible() && !await page.locator('#pl-step').isVisible(), JSON.stringify(box));
    assert(await page.locator('.pl-board svg:visible [data-a]').count() === byId(PAGES[0].id).objects.length && !await page.locator('.pl-board svg:visible [data-ball]').isVisible(), 'the drawing'); await ctx.close();
  }
});
test('nothing jumps while the page loads and the play runs', async () => {
  if (engine !== 'chromium') return;
  for (const size of [IPHONE, COMPUTER]) {
    const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, serviceWorkers: 'block' }); await ctx.route(u => u.origin !== BASE, r => r.abort()); const page = await ctx.newPage();
    await page.addInitScript(() => { window.shift = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.shift += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await page.goto(BASE + address(PAGES[2])); await page.waitForTimeout(3500); const v = await page.evaluate(() => window.shift); assert(v < 0.01, `${size}: ${v}`); await ctx.close();
  }
});
test('it fits every screen: nothing to push sideways, buttons for a thumb, the play in the first view', async () => {
  const pages = [['', '/plays/'], ...PAGES.map(p => [p.id, address(p)])];
  await Promise.all([SMALL, IPHONE, ANDROID, IPAD, COMPUTER].map(async size => {
    const { ctx, page } = await open(size, '/plays/', { still: true });
    for (const [id, at] of pages) {
      await page.goto(BASE + at); const s = await page.evaluate(() => { const box = q => { const e = [...document.querySelectorAll(q)].find(e => e.getClientRects().length); const r = e && e.getBoundingClientRect(); return r && [r.left, r.top, r.width, r.height]; };
        return { over: document.documentElement.scrollWidth - innerWidth, wide: [...document.querySelectorAll('main *')].filter(e => !e.closest('svg') && e.getBoundingClientRect().right > innerWidth + 1).length, board: box('.pl-board'), play: box('#pl-play'), step: box('#pl-step'), go: box('.pl-go'), text: Math.min(...[...document.querySelectorAll('main p, main li')].map(e => parseFloat(getComputedStyle(e).fontSize))) }; });
      assert(s.over <= 0 && !s.wide, `${at} at ${size}: ${s.over} px too wide, ${s.wide}`); assert(s.text >= 13, `${at}: ${s.text} px text`);
      if (!id) continue;
      for (const b of [s.play, s.step, s.go]) assert(b[2] >= 44 && b[3] >= 44, `${at} at ${size}: a button of ${b.slice(2)}`);
      assert(s.board[1] + s.board[3] * 0.5 < size[1], `${at} at ${size}: the play starts at ${s.board[1]}, ${s.board[3]} high`);
    }
    await ctx.close();
  }));
});
test('the button opens exactly this play, for a new visitor, with nothing over it', async () => {
  for (let i = 0; i < PAGES.length; i += 5) await Promise.all(PAGES.slice(i, i + 5).map(async p => {
    const { ctx, page } = await open(COMPUTER, address(p)); await page.click('.pl-go'); await page.waitForURL(/\/app/);
    await page.waitForFunction(() => document.querySelector('.player-token') && state.objects.length, null, { timeout: 9000 }).catch(() => {}); await page.waitForTimeout(900);
    const s = await page.evaluate(() => ({ court: state.courtId, arrows: state.objects.map(o => o.points), labels: [...document.querySelectorAll('.player-token')].map(t => t.innerText.trim()).filter(Boolean), over: [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id) })), play = byId(p.id);
    assert(s.court === play.courtId && JSON.stringify(s.arrows) === JSON.stringify(play.objects.map(o => o.points)), `${p.id}: ${s.court}, ${JSON.stringify(s.arrows)}`);
    assert(play.tokens.every(t => s.labels.includes(t.label)) && !s.over.length, `${p.id}: ${s.labels}, over it: ${s.over}`); await ctx.close();
  }));
});
test('the button is counted with the play, and sent only after Accept', async () => {
  const p = PAGES[1];
  for (const [choice, sent] of [['yes', true], ['no', false]]) {
    const { ctx, page, asked } = await open(IPHONE, address(p), { choice }); await page.evaluate(() => addEventListener('click', e => { if (e.target.closest('a[href]')) e.preventDefault(); }));
    await page.click('.pl-go'); const got = await page.evaluate(() => dataLayer.map(a => [...a]).filter(a => a[0] === 'event' && a[1] === 'play_page_open').map(a => a[2].play_id).join());
    assert(got === p.id, got); assert(asked.some(u => /googletagmanager/.test(u)) === sent && !asked.some(u => /facebook/.test(u)), `${choice}: ${asked}`); await ctx.close();
  }
});

const only = process.argv[2], WANTED = (process.env.ENGINES || 'chromium,webkit').split(',');
const IN_BROWSER = tests.findIndex(t => /starts by itself/.test(t.name));
let failed = 0, ran = 0;
const run = async (list, tag) => { for (const t of list) { if (only && !t.name.includes(only)) continue; ran++; const t0 = Date.now(); try { await t.fn(); console.log(`  ✓ ${tag}${t.name} (${Date.now() - t0} ms)`); } catch (e) { failed++; console.log(`  ✗ ${tag}${t.name}\n      ${String(e.message).slice(0, 600)}`); } } };
await run(tests.slice(0, IN_BROWSER), '');
for (engine of WANTED) {
  try { browser = await pw[engine].launch(); } catch (e) { if (engine === 'chromium' || process.env.CI) throw e; console.log(`  – ${engine} is not here`); continue; }
  const queue = tests.slice(IN_BROWSER); await Promise.all([1, 2, 3].map(async () => { for (let t; (t = queue.shift());) await run([t], `[${engine}] `); })); await browser.close();
}
srv.close(); console.log(`\n${ran - failed}/${ran} passed`); process.exit(failed ? 1 : 0);
