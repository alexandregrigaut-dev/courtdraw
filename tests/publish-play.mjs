// Tests for publishing a play and for showing plays other people published.
//
// Two halves of the same promise. What goes in: _play-validate.js accepts
// everything the app can draw and refuses the rest. What comes out: a name, a
// label or an author is shown exactly as typed, whatever characters it holds,
// on every page that lists plays.
//
// Run: node tests/publish-play.mjs

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

function loadChromium() {
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id).chromium; } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}

// ── Function under test, with Firestore and sign-in stubbed ───────────────────
let stored = null, user = {};
const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request !== 'firebase-admin') return realLoad.apply(this, arguments);
  const firestore = () => ({ collection: () => ({ doc: () => ({
    id: 'play1234567890',
    get: async () => ({ exists: true, data: () => user }),
    set: async (d) => { stored = d; },
  }) }) });
  firestore.FieldValue = { serverTimestamp: () => 'now' };
  return { apps: [{}], credential: { cert: () => ({}) }, firestore,
    auth: () => ({ verifyIdToken: async () => ({ uid: 'u1' }) }) };
};
const { handler } = require(path.join(ROOT, 'netlify/functions/publish-community-play.js'));
const { validatePlay, SPORT_BY_COURT, TACTIC_TYPES, AGE_GROUPS, LIMITS } =
  require(path.join(ROOT, 'netlify/functions/_play-validate.js'));
const { playToSvg } = require(path.join(ROOT, 'netlify/functions/_play-render.js'));
Module._load = realLoad;

const APP = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8');
const ink = { color: '#ef4444', lineWidth: 3 };
const play = (over = {}) => ({
  name: 'Corner routine', courtId: 'football_full', sport: 'Football / Soccer',
  tacticType: 'set_play', ageGroup: 'Adult', currentPhase: 0, authorName: 'someone',
  objects: [{ type: 'arrow', ...ink, points: [[100, 100], [400, 300]] }],
  tokens: [{ team: 'blue', label: '9', pct: [0.3, 0.4] }],
  phases: [], ...over,
});
const publish = async (body, profile = { plan: 'pro', username: 'coach_one' }) => {
  stored = null; user = profile;
  return handler({ httpMethod: 'POST', headers: { authorization: 'Bearer t' },
    body: typeof body === 'string' ? body : JSON.stringify(body) });
};
const accepted = (over) => validatePlay(play(over)).error === undefined;

// ── What may be published ─────────────────────────────────────────────────────

test('a play drawn in the app is published as it was drawn', async () => {
  const res = await publish(play());
  assert(res.statusCode === 200, res.body);
  assert(stored.sport === 'Football / Soccer' && stored.category === 'Set Play', 'sport and category');
  assert(JSON.parse(stored.objectsJson)[0].points[1][0] === 400, 'the drawing is stored unchanged');
  assert(stored.authorName === 'coach_one', 'the author is the account username');
  assert(!('saveCount' in stored), 'no count is written');
});

test('the author name comes from the account, never from the request', async () => {
  await publish(play({ authorName: 'Someone Else' }));
  assert(stored.authorName === 'coach_one', stored.authorName);
  await publish(play({ authorName: 'Someone Else' }), { plan: 'pro' });
  assert(stored.authorName === 'Coach', 'an account without a username is shown as Coach');
});

test('every court in the app can be published, under its own sport', async () => {
  const courts = [...APP.matchAll(/^\s*\{?\s*id:'([a-z_]+)',\s*name:'([^']+)',\s*category:/gm)].map(m => [m[1], m[2]]);
  assert(courts.length === Object.keys(SPORT_BY_COURT).length,
    `${courts.length} courts in the app, ${Object.keys(SPORT_BY_COURT).length} on the server`);
  for (const [courtId, name] of courts) {
    const sport = name.replace(/ \(.*\)/, '');
    assert(SPORT_BY_COURT[courtId] === sport, `${courtId}: ${SPORT_BY_COURT[courtId]} is not ${sport}`);
    assert(accepted({ courtId, sport }), `${courtId} was refused`);
  }
});

test('every tactic type and age group in the form is accepted', async () => {
  for (const [id, list] of [['pub-tactic-type', TACTIC_TYPES], ['pub-age-group', AGE_GROUPS]]) {
    const select = APP.split(`id="${id}"`)[1].split('</select>')[0];
    const values = [...select.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]);
    assert(values.length > 3, `no options found for ${id}`);
    const missing = values.filter(v => !list.includes(v));
    assert(!missing.length, `${id}: the server does not know ${missing}`);
  }
});

test('every kind of shape the app has drawn is accepted', async () => {
  const line = { x1: 1, y1: 2, x2: 300, y2: 200.5 };
  for (const o of [
    { type: 'arrow', ...line }, { type: 'dashed-arrow', ...line }, { type: 'line', ...line },
    { type: 'line', points: [[0, 0], [5, 5], [9, 9]] },
    { type: 'arc', ...line, cpx: 50, cpy: -40 }, { type: 'arc', points: [[0, 0], [5, 5], [9, 0]] },
    { type: 'circle', cx: 10, cy: 10, r: 40 },
    { type: 'rect', ...line }, { type: 'rect', x: 1, y: 1, w: 50, h: 20 },
    { type: 'text', nx: 10, ny: 20, text: 'Press here' },
    { type: 'text', nx: 10, ny: 20, text: '2 < 3 & "go"', fontSize: 28 },
  ]) assert(accepted({ objects: [{ ...ink, ...o }] }), JSON.stringify(o));
});

test('anything else is refused, and nothing is stored', async () => {
  const obj = (o) => ({ objects: [{ type: 'arrow', ...ink, points: [[0, 0], [1, 1]], ...o }] });
  const tok = (t) => ({ tokens: [{ team: 'blue', label: '1', pct: [0, 0], ...t }] });
  const cases = {
    'no name': { name: '  ' }, 'name not text': { name: { a: 1 } },
    'name too long': { name: 'x'.repeat(LIMITS.name + 1) }, 'line break in name': { name: 'a\nb' },
    'unknown court': { courtId: 'moon' }, 'inherited court name': { courtId: 'constructor' },
    'court not text': { courtId: ['padel'] }, 'sport of another court': { sport: 'Tennis' },
    'unknown tactic type': { tacticType: 'magic' }, 'inherited tactic type': { tacticType: 'toString' },
    'unknown age group': { ageGroup: 'U99' }, 'extra field': { isClubOnly: true },
    'objects missing': { objects: undefined }, 'objects not a list': { objects: 'x' },
    'unknown shape': obj({ type: 'image' }), 'extra shape field': obj({ note: 'x' }),
    'named colour': obj({ color: 'red' }), 'colour not text': obj({ color: 5 }),
    'width as text': obj({ lineWidth: '3' }), 'width too big': obj({ lineWidth: 1e6 }),
    'point as text': obj({ points: [['0', 0], [1, 1]] }), 'point too far': obj({ points: [[0, 0], [1e9, 1]] }),
    'one point': obj({ points: [[0, 0]] }), 'missing end': obj({ points: undefined, x1: 1, y1: 1 }),
    'too many points': obj({ points: Array(LIMITS.points + 1).fill([1, 1]) }),
    'too many shapes': { objects: Array(LIMITS.objects + 1).fill(obj().objects[0]) },
    'unknown team': tok({ team: 'green' }), 'long label': tok({ label: 'LONGER' }),
    'position as text': tok({ pct: ['0', 0] }), 'extra player field': tok({ href: 'x' }),
    'too many players': { tokens: Array(LIMITS.tokens + 1).fill(tok().tokens[0]) },
    'bad shape in a phase': { phases: [{ objects: [{ type: 'image' }], tokens: [] }] },
    'extra field in a phase': { phases: [{ objects: [], tokens: [], note: 1 }] },
    'too many phases': { phases: Array(LIMITS.phases + 1).fill({ objects: [], tokens: [] }) },
    'phase out of range': { currentPhase: 4 },
    'too large': { phases: Array(20).fill({ tokens: [], objects: Array(400).fill(obj().objects[0]) }) },
  };
  for (const [what, over] of Object.entries(cases)) {
    const res = await publish(play(over));
    assert([400, 413].includes(res.statusCode) && stored === null, `${what}: ${res.statusCode}`);
    assert(/^[A-Z].*\.$/.test(res.body), `${what}: the coach needs a sentence, got "${res.body}"`);
  }
  for (const raw of ['null', '[]', '"x"', '{']) assert((await publish(raw)).statusCode === 400, raw);
});

test('who is not on the court is left out, with the marks the app keeps for itself', () => {
  const off = [{ team: 'red', label: 'Secret', pct: [0.5, 0.5], at: 1 }], own = { team: 'blue', label: '12', pct: [0.4, 0.4], own: true }, { own: _, ...plain } = own;
  const board = { objects: [], tokens: [own], off }, r = validatePlay(play({ tokens: [own], off, phases: [board, board] }));
  assert(!r.error, r.error); const text = JSON.stringify(r); assert(!/Secret|"own"|"off"/.test(text) && text.includes(JSON.stringify(plain)), text);
});

test('publishing still needs Pro or Club', async () => {
  assert((await publish(play(), { plan: 'free' })).statusCode === 403, 'free');
  assert((await publish(play(), { plan: 'club' })).statusCode === 200, 'club');
});

// ── In a browser ──────────────────────────────────────────────────────────────

const AUTH = `const u=window.__user||null;
export const getAuth=()=>({currentUser:u,authStateReady:async()=>{}});
export const onAuthStateChanged=(a,cb)=>{setTimeout(()=>cb(u),0);return()=>{}};
export const getAdditionalUserInfo=()=>({isNewUser:false}); export function GoogleAuthProvider(){}
const p=async()=>{}; export {p as signOut,p as setPersistence,p as signInWithPopup,p as createUserWithEmailAndPassword,p as signInWithEmailAndPassword,p as sendPasswordResetEmail};
export const browserLocalPersistence={},browserSessionPersistence={};`;
const STORE = `export const getFirestore=()=>({}),doc=()=>({}),collection=()=>({}),arrayUnion=()=>({});
export const getDoc=async()=>({exists:()=>false,data:()=>({})}); export const getDocs=async()=>({forEach(){},docs:[],empty:true});
export const setDoc=async()=>{},deleteDoc=async()=>{};`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
let server, base, browser;

async function open(url, plays = [], viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport });
  await ctx.route(u => u.origin !== base, r => r.abort());
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' },
      body: u.includes('auth') ? AUTH : u.includes('firestore') ? STORE : 'export const initializeApp=()=>({});' });
  });
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ plays, total: plays.length }) }));
  const page = await ctx.newPage();
  page.__errs = [];
  page.on('pageerror', e => page.__errs.push(e.message));
  await page.goto(base + url);
  await page.waitForTimeout(700);
  return page;
}

// Every character that means something in markup, in every text field.
const ODD = `A "B" 'C' <i class="odd">D</i> & E`;
const oddPlay = {
  id: 'oddplay12345', name: ODD, courtId: 'football_full', sport: ODD, category: ODD, tacticType: ODD,
  ageGroup: ODD, authorName: ODD, saveCount: ODD, publishedAt: null, currentPhase: 0,
  objects: [{ type: 'arrow', color: ODD, lineWidth: ODD, points: [[ODD, 1], [2, ODD]] },
            { type: 'circle', color: ODD, cx: ODD, cy: 1, r: ODD }, { type: 'text', color: ODD, nx: ODD, ny: 1, text: ODD, fontSize: ODD },
            { type: 'rect', color: ODD, x: ODD, y: ODD, w: ODD, h: ODD }, { type: 'arc', color: ODD, x1: ODD }, null],
  tokens: [{ team: 'blue', label: ODD, pct: [ODD, 0.5] }, { team: 'red', label: 7, pct: [0.2, 0.5] }, null],
  phases: [],
};

test('the community page shows a name exactly as typed', async () => {
  const page = await open('/community.html', [oddPlay, { ...oddPlay, id: 'secondplay1234', courtId: 'constructor' }]);
  await page.click('.filter-pill[data-sport="all"]');
  const got = await page.evaluate(() => ({ text: document.body.innerText, odd: document.querySelectorAll('.odd').length,
    cards: document.querySelectorAll('a[href*="oddplay12345"], [href*="secondplay1234"]').length }));
  assert(got.text.includes(ODD), 'the name is not shown as typed');
  assert(got.odd === 0, 'typed text became an element of the page');
  assert(got.cards >= 2, `a play is missing: ${got.cards}`);
  assert(!page.__errs.length, page.__errs.join(' | '));
  await page.context().close();
});

test('a profile page shows a name exactly as typed', async () => {
  const page = await open('/profile.html?u=coach_one', [oddPlay]);
  const got = await page.evaluate(() => ({ text: document.body.innerText, odd: document.querySelectorAll('.odd').length }));
  assert(got.text.includes(ODD), 'the name is not shown as typed');
  assert(got.odd === 0, 'typed text became an element of the page');
  assert(!page.__errs.length, page.__errs.join(' | '));
  await page.context().close();
});

test('the library inside the app shows it as typed, and its filters still work', async () => {
  const plain = { ...oddPlay, id: 'plainplay12345', name: 'Plain one', sport: "Gaelic O'Neill \\ rules", category: 'Offense',
    objects: play().objects, tokens: play().tokens };
  const page = await open('/courtdraw-app.html', [oddPlay, plain]);
  await page.evaluate((plays) => {
    window.__currentUser = { uid: 'u1', getIdToken: async () => 't' };
    window.__communityPlays = plays.map(p => ({ ...p, authorUid: 'u1' }));
    document.getElementById('community-library-modal').classList.add('open');
    commLibState.tab = 'community'; commLibState.sport = 'All'; commLibState.filter = 'All';
    commLibState.page = 99;   // ours come first
    _renderCommSportTabs(); _renderCommFilterBar(); renderCommunityGrid();
  }, [oddPlay, plain]);
  const modal = () => page.evaluate(() => {
    const m = document.getElementById('community-library-modal');
    return { text: m.textContent, odd: m.querySelectorAll('.odd').length };
  });
  let got = await modal();
  assert(got.text.includes(ODD) && got.text.includes('Plain one'), 'both plays are listed as typed');
  assert(got.odd === 0, 'typed text became an element of the page');
  // A sport with a quote and a backslash in it must still filter.
  await page.evaluate((s) => [...document.querySelectorAll('[data-sport]')].find(b => b.dataset.sport === s).click(), plain.sport);
  got = await modal();
  const grid = await page.evaluate(() => document.querySelectorAll('#community-lib-grid > .comm-card [aria-label^="Load "]').length);
  assert(grid === 1 && got.text.includes('Plain one'), `the sport filter shows ${grid} plays`);
  assert(!page.__errs.length, page.__errs.join(' | '));
  await page.context().close();
});

test('the play page draws a play with unusable values instead of failing', async () => {
  const svg = playToSvg(oddPlay);
  assert(!svg.includes('<i class='), 'typed text became an element of the drawing');
  assert(playToSvg({ ...oddPlay, courtId: 'constructor' }).includes('<svg'), 'unknown court');
});

test('ready-made plays, default line-ups and formations can all be published', async () => {
  const page = await open('/courtdraw-app.html');
  const boards = await page.evaluate(async () => {
    const { getDefaultTokens, getFormations } = await import('/src/sports-config.js');
    const out = [];
    for (const c of COURTS) {
      const sport = c.name.replace(/ \(.*\)/, '');
      const add = (from, tokens, objects = []) => out.push({ from: `${c.id} ${from}`, body: { name: 'x', courtId: c.id, sport, objects, tokens } });
      add('default', getDefaultTokens(c.id) || []);
      for (const f of getFormations(c.id) || []) add('formation', f.tokens || []);
      for (const t of (window.TACTICS_LIBRARY || []).filter(t => t.courtId === c.id)) add(t.name, t.tokens || [], t.objects || []);
    }
    return out;
  });
  assert(boards.length > 130, `only ${boards.length} boards found`);
  const refused = boards.filter(b => validatePlay(b.body).error).map(b => b.from);
  assert(!refused.length, `${refused.length} refused: ${refused.slice(0, 5)}`);
  await page.context().close();
});

test('what the drawing tools produce can be published', async () => {
  const page = await open('/courtdraw-app.html');
  await page.evaluate(() => { state.isPro = true; switchCourt('football_full', false); state.objects = []; });
  await page.waitForTimeout(1200);   // the welcome opens shortly after the first load
  await page.evaluate(() => dismissWelcome());
  // A stroke that starts on a player moves the player instead.
  await page.addStyleTag({ content: '.player-token { pointer-events: none !important; }' });
  for (const tool of ['arrow', 'dashed-arrow', 'line', 'arc', 'circle', 'rect']) {
    await page.evaluate((t) => { document.querySelectorAll('.modal-overlay.open,.open').forEach(m => m.classList.remove('open')); setTool(t); }, tool);
    await page.waitForTimeout(400);   // the toolbar may open, which resizes the board
    const box = await page.locator('#drawing-canvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.45, { steps: 6 });
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 6 });
    await page.mouse.up();
  }
  const board = await page.evaluate(() => JSON.parse(JSON.stringify({ objects: state.objects, tokens: state.tokenPositions })));
  assert(new Set(board.objects.map(o => o.type)).size === 6, `drew ${board.objects.map(o => o.type)}`);
  const { error } = validatePlay(play({ ...board, phases: [board] }));
  assert(!error, `${error} ${JSON.stringify(board.objects)}`);
  await page.context().close();
});

// ── Runner ────────────────────────────────────────────────────────────────────
server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
base = `http://127.0.0.1:${server.address().port}`;
browser = await loadChromium().launch();
let passed = 0; const failures = [];
for (const t of tests) {
  try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; }
  catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); failures.push(t.name); }
}
await browser.close(); server.close();
console.log(`\n${passed}/${tests.length} passed`);
process.exit(failures.length ? 1 : 0);
