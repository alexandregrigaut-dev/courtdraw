// Sharing a play by link is free, for the play on the court they may use.
//
// More than one phase, and playing it as an animation, stay Pro. On a phone the
// link goes to the phone's own share sheet, elsewhere to the clipboard. The page
// a link opens leads to an empty board of the same sport, without an account.
//
// The real pages in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/free-share.mjs [part of a test name]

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
const events = (page, name) => page.evaluate((name) => [...dataLayer].map(a => [...a]).filter(a => a[0] === 'event' && a[1] === name).map(a => a[2]), name);
const toast = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
const isOpen = (page, id) => page.evaluate((id) => document.getElementById(id).classList.contains('open'), id);
const read = (page, list) => page.evaluate((l) => window[l], list);
async function draw(page) {
  await page.evaluate(() => {
    const r = canvas.getBoundingClientRect(), at = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: r.left + r.width * x, clientY: r.top + r.height * y }));
    canvas.setPointerCapture = () => {};
    state.tool = 'arrow'; at('pointerdown', .3, .3); at('pointermove', .5, .5); at('pointerup', .6, .6);
  });
}
const encode = play => Buffer.from(encodeURIComponent(JSON.stringify(play)), 'latin1').toString('base64');
const TOKENS = [{ team: 'blue', label: '7', pct: [0.3, 0.4] }, { team: 'red', label: '9', pct: [0.98, 0.5] }, { team: 'red', label: '4', pct: [0.5, 0.98] }];
const PLAY = { courtId: 'padel', objects: [{ type: 'arrow', color: '#ffffff', lineWidth: 3, points: [[120, 90], [640, 420]] }], tokens: TOKENS };
const LINK = '/s?p=' + encodeURIComponent(encode(PLAY));
const LINE = 'Link ready. With Pro your play moves, phase by phase.', COPIED = 'Link copied, paste it anywhere. With Pro your play moves, phase by phase.';

// ── Who may share what ───────────────────────────────────────────────────────
test('a play on the free court is shared without an account or a plan', async () => {
  const { ctx, page } = await open(COMPUTER); await draw(page); await tapShare(page);
  const [url] = await read(page, 'copied');
  assert(url && url.startsWith(BASE + '/s?p='), `copied: ${String(url).slice(0, 60)}`);
  assert(!(await isOpen(page, 'modal-feature-preview')) && !(await isOpen(page, 'modal-paywall')), 'a Pro window opened');
  assert(!(await page.evaluate(() => document.getElementById('btn-share').classList.contains('pro-lock'))), 'the button has a lock');
  await page.goto(url);
  assert(/<path d="M/.test(await page.content()) && /futsal/i.test(await page.title()), 'the link does not show the play');
  await ctx.close();
});

test('before the first drawing any court can be shared, and the Whiteboard always', async () => {
  const { courtdraw_free_court: _, ...NEW } = KNOWN;
  for (const [storage, court] of [[NEW, 'padel'], [KNOWN, 'whiteboard']]) {
    const { ctx, page } = await open(COMPUTER, `/app?court=${court}`, { storage }); await tapShare(page);
    assert((await read(page, 'copied')).length === 1, `${court}: not shared`);
    await ctx.close();
  }
});

test('a court they may not use is not shared', async () => {
  const { ctx, page } = await open(PHONE, '/app?court=padel'); await tapShare(page);
  assert(await isOpen(page, 'modal-paywall'), 'no paywall');
  assert(!(await read(page, 'shared')).length && !(await read(page, 'copied')).length, 'shared anyway');
  assert((await events(page, 'paywall_shown'))[0].source === 'locked_court');
  await plan(page, 'pro'); await page.evaluate(() => closeModal('modal-paywall')); await tapShare(page);
  assert((await read(page, 'shared')).length === 1, 'Pro cannot share it');
  await ctx.close();
});

test('a play with more than one phase stays Pro, and so does the animation', async () => {
  const { ctx, page } = await open(PHONE);
  await page.evaluate(() => { state.phases.push(JSON.parse(JSON.stringify(state.phases[0]))); updatePhaseUI(); });
  await tapShare(page); await page.locator('.share-way', { hasText: 'Send a link' }).click();
  assert(await isOpen(page, 'modal-paywall') && !(await read(page, 'shared')).length && !(await read(page, 'copied')).length, 'shared for free');
  assert(/more than one phase/i.test(await page.textContent('#paywall-reason')), 'it does not say why');
  assert((await events(page, 'paywall_shown'))[0].source === 'share_phases');
  await page.evaluate(() => { closeModal('modal-paywall'); toggleAnimation(); });
  assert(await isOpen(page, 'modal-feature-preview'), 'the animation is free');
  await page.evaluate(() => { closeModal('modal-feature-preview'); addPhase(); });
  assert(await isOpen(page, 'modal-feature-preview') && await page.evaluate(() => state.phases.length) === 2, 'adding a phase is free');
  await page.evaluate(() => closeModal('modal-feature-preview')); await plan(page, 'club'); await tapShare(page); await page.locator('.share-way', { hasText: 'Send a link' }).click();
  assert((await read(page, 'shared')).length === 1, 'Club cannot share it');
  await ctx.close();
});

// ── The phone's share sheet, or the clipboard ────────────────────────────────
test('a phone opens its share sheet, inside the tap', async () => {
  for (const size of [PHONE, [844, 390]]) {
    const { ctx, page } = await open(size); await tapShare(page);
    const [sent] = await read(page, 'shared');
    assert(sent && sent.url.startsWith(BASE + '/s?p='), `${size}: shared ${JSON.stringify(sent)}`);
    assert((await read(page, 'inTap'))[0] === true, `${size}: after the tap was over`);
    assert(!(await read(page, 'copied')).length, `${size}: copied as well`);
    await ctx.close();
  }
});

test('without a share sheet, or when it fails, the link is copied', async () => {
  for (const [size, share] of [[PHONE, 'none'], [PHONE, 'NotAllowedError'], [COMPUTER, 'sent'], [[768, 1024], 'sent']]) {
    const { ctx, page } = await open(size, '/app', { share }); await tapShare(page);
    assert((await read(page, 'copied')).length === 1, `${size} ${share}: not copied`);
    assert((await events(page, 'share_play'))[0].method === 'copy', `${size} ${share}: method`);
    await ctx.close();
  }
});

test('nothing happens when they close the share sheet', async () => {
  const { ctx, page } = await open(PHONE, '/app', { share: 'AbortError' });
  await page.evaluate(() => { document.getElementById('toast').className = ''; });
  await tapShare(page);
  assert((await read(page, 'shared')).length === 1, 'the share sheet did not open');
  assert(!(await read(page, 'copied')).length && !(await events(page, 'share_play')).length && !(await toast(page)), 'something happened');
  await ctx.close();
});

test('where nothing can be copied either, the link is in the address', async () => {
  for (const clipboard of ['none', 'NotAllowedError']) {
    const { ctx, page } = await open(PHONE, '/app', { share: 'none', clipboard }); await tapShare(page);
    assert(await page.evaluate(() => location.hash.startsWith('#s=')) && /address bar/.test(await toast(page)), `${clipboard}: ${await toast(page)}`);
    assert((await events(page, 'share_play'))[0].method === 'address_bar');
    await ctx.close();
  }
});

// ── What they see afterwards ─────────────────────────────────────────────────
test('one short line after a free share, once per session, with a button to the paywall', async () => {
  for (const size of [PHONE, COMPUTER]) {
    const { ctx, page } = await open(size); await tapShare(page);
    assert((await toast(page)).startsWith(size === PHONE ? LINE : COPIED), `${size}: ${await toast(page)}`);
    await page.click('#toast-cta-btn');
    assert(await isOpen(page, 'modal-paywall') && (await events(page, 'paywall_shown'))[0].source === 'share', `${size}: the paywall`);
    await page.evaluate(() => closeModal('modal-paywall')); await tapShare(page);
    assert(await toast(page) === (size === PHONE ? '' : 'Share link copied to clipboard!'), `${size}, second time: ${await toast(page)}`);
    await ctx.close();
  }
});

test('Pro and Club see what they saw before', async () => {
  const { ctx, page } = await open(COMPUTER); await plan(page, 'pro'); await tapShare(page);
  assert(/^Link copied! With Club, your whole coaching staff/.test(await toast(page)), await toast(page));
  await tapShare(page); assert(await toast(page) === 'Share link copied to clipboard!', await toast(page));
  await ctx.close();
  const club = await open(COMPUTER); await plan(club.page, 'club'); await tapShare(club.page);
  assert(await toast(club.page) === 'Share link copied to clipboard!', await toast(club.page));
  await club.ctx.close();
});

test('Share stands beside Save, in view, on tablets and computers', async () => {
  for (const size of [COMPUTER, [1280, 720], [768, 1024], [1024, 768]]) for (const more of ['0', '1']) {
    const { ctx, page } = await open(size, '/app', { storage: { ...KNOWN, tb_expanded: more } });
    for (const end of [0, 9999]) {
      const [save, share] = await page.evaluate(x => { document.getElementById('toolbar').scrollLeft = x; return ['btn-save', 'btn-share'].map(i => { const b = document.getElementById(i).getBoundingClientRect(); return [b.left, b.right, b.width]; }); }, end);
      assert(save[0] >= 0 && share[2] > 30 && share[0] >= save[1] - 1 && share[0] - save[1] < 12 && share[1] <= size[0], `${size}, More ${more}, bar at ${end}: Save ${save}, Share ${share}`);
    }
    await ctx.close();
  }
});

test('Present has a lock for who has no Club plan, and opens the plans', async () => {
  for (const who of ['free', 'pro', 'club']) {
    const { ctx, page } = await open(COMPUTER, '/app', { storage: { ...KNOWN, tb_expanded: '1' } }); if (who !== 'free') await plan(page, who);
    const locked = await page.evaluate(() => { const b = document.getElementById('btn-present'); return b.getBoundingClientRect().width > 0 && b.classList.contains('pro-lock'); });
    assert(locked === (who !== 'club'), `${who}: lock ${locked}`);
    await page.evaluate(() => document.getElementById('btn-present').click()); await page.waitForTimeout(200);
    const got = [await isOpen(page, who === 'pro' ? 'modal-pro-upgrade' : 'modal-paywall'), await page.evaluate(() => document.body.classList.contains('presentation-mode'))];
    assert(String(got) === (who === 'club' ? 'false,true' : 'true,false'), `${who}: ${got}`);
    if (who !== 'club') assert(/presentation mode/i.test(await page.textContent(who === 'pro' ? '#modal-pro-upgrade' : '#paywall-reason')), `${who}: it does not say why`);
    await ctx.close();
  }
});

// ── The shared page and the shared board ─────────────────────────────────────
for (const size of [PHONE, COMPUTER]) test(`the shared page at ${size[0]}: the play, the name and an empty board of the same sport`, async () => {
  const { ctx, page } = await open(size, LINK, { storage: {}, ready: false });
  assert(/CourtDraw/.test(await page.textContent('.sub')), 'no name');
  const clear = await page.evaluate(() => { const b = [...document.querySelectorAll('.board > svg')].find(s => s.getBoundingClientRect().width).getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2).closest('.board') !== null && b.right <= innerWidth; });
  assert(clear, 'the play is covered or cut off');
  await page.click('a:has-text("Draw your own")'); await appReady(page); await page.waitForTimeout(700);
  const u = new URL(page.url());
  assert(u.pathname === '/app' && u.search === '?court=padel&utm_source=shared_board&utm_medium=share_page&utm_campaign=viral_loop', u.href);
  assert(await page.evaluate(() => state.courtId === 'padel' && !state.objects.length && !document.querySelector('.modal-backdrop.open')), 'not an empty padel board');
  await ctx.close();
});

for (const size of [PHONE, [844, 390], COMPUTER]) test(`the shared board at ${size[0]}: the name and the invitation, beside the play`, async () => {
  const { ctx, page } = await open(size, '/app#s=' + encodeURIComponent(encode(PLAY)), { storage: {} });
  const bar = page.locator('#share-footer');
  assert(/CourtDraw/.test(await bar.innerText()) && !/sign up|account →/i.test(await bar.innerText()), await bar.innerText());
  const [under, over] = await page.evaluate(() => {
    const f = document.getElementById('share-footer').getBoundingClientRect();
    const b = [...document.querySelectorAll('.player-token')].map(t => t.getBoundingClientRect());
    return [b.filter(r => r.bottom > f.top && r.top < f.bottom).length, f.bottom > innerHeight + 1];
  });
  assert(!under && !over, `${under} players under it, off the screen: ${over}`);
  if (size[1] < 800) assert(await page.evaluate(() => document.getElementById('pt-bottom-hint').getBoundingClientRect().bottom <= document.getElementById('share-footer').getBoundingClientRect().top || innerWidth > 900), 'the three dots lie on it');
  await page.click('#share-footer-cta'); await appReady(page); await page.waitForTimeout(700);
  assert(new URL(page.url()).search === '?court=padel&utm_source=shared_board&utm_medium=viewer_footer&utm_campaign=viral_loop', page.url());
  assert(await page.evaluate(() => state.courtId === 'padel' && !state.objects.length && !document.body.classList.contains('share-view') && !document.querySelector('.modal-backdrop.open')), 'not an empty padel board');
  await draw(page);
  assert(await page.evaluate(() => state.objects.length) === 1, 'they cannot draw');
  await ctx.close();
});

test('someone with an account sees the whole board, without the invitation', async () => {
  const { ctx, page } = await open(PHONE, '/app#s=' + encodeURIComponent(encode(PLAY)));
  const height = () => page.evaluate(() => Math.round(document.getElementById('board-area').getBoundingClientRect().height));
  assert(await height() < 760, 'no room for the invitation');
  await page.evaluate(() => document.body.classList.add('is-signed-in')); await page.waitForTimeout(300);
  assert(await height() === 760 && !(await page.isVisible('#share-footer')) && await page.evaluate(() => parseFloat(document.getElementById('court-container').style.width)) === 760, 'the room is still kept');
  await ctx.close();
});

test('a link with a made-up sport still leads to a board', async () => {
  const { ctx, page } = await open(PHONE, '/s?p=' + encodeURIComponent(encode({ ...PLAY, courtId: 'x"&y=<b>' })), { storage: {}, ready: false });
  await page.click('a:has-text("Draw your own")'); await appReady(page);
  assert(new URL(page.url()).searchParams.get('y') === null, page.url());
  await ctx.close();
});

// ── What Google Analytics is told ────────────────────────────────────────────
test('share_play says the plan and the method, and nothing about the play', async () => {
  for (const [p, size, method] of [['free', PHONE, 'share_sheet'], ['pro', PHONE, 'share_sheet'], ['club', COMPUTER, 'copy']]) {
    const { ctx, page } = await open(size); await plan(page, p); await tapShare(page);
    const [e] = await events(page, 'share_play');
    assert(JSON.stringify(e) === JSON.stringify({ event_category: 'engagement', court_id: 'futsal', plan: p, method }), JSON.stringify(e));
    await ctx.close();
  }
});

test('opening a shared play and starting to draw are told once each', async () => {
  const { ctx, page } = await open(PHONE, '/app#s=' + encodeURIComponent(encode(PLAY)), { storage: {} });
  const say = async (name, more = {}) => { const e = await events(page, name); assert(JSON.stringify(e) === JSON.stringify([{ event_category: 'engagement', court_id: 'padel', ...more }]), `${name}: ${JSON.stringify(e)}`); };
  await say('shared_play_opened');
  assert(!(await events(page, 'shared_play_draw')).length, 'before anything was drawn');
  await draw(page); await draw(page); await say('shared_play_draw', { board: 'shared' });
  await page.click('#share-footer-cta'); await appReady(page);
  assert(!(await events(page, 'shared_play_opened')).length, 'an empty board is not a shared play');
  await draw(page); await draw(page); await say('shared_play_draw', { board: 'own' });
  await ctx.close();
  const own = await open(PHONE); await draw(own.page);
  assert(!(await events(own.page, 'shared_play_opened')).length && !(await events(own.page, 'shared_play_draw')).length, 'told for their own board');
  await own.ctx.close();
});

test('neither Google nor Meta can read the play from the address or from the page before', async () => {
  const { ctx, page } = await open(PHONE, LINK, { storage: { courtdraw_privacy_choice: answer('yes') }, ready: false });
  await ctx.route(/googletagmanager|facebook/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.told = (window.told || []).concat(location.href, document.referrer);' }));
  for (const link of ['Open this play', 'Draw your own']) {
    await page.goto(BASE + LINK);
    await page.click(`a:has-text("${link}")`); await appReady(page);
    const told = await page.waitForFunction(() => window.told && window.told.length === 4 && window.told).then(h => h.jsonValue());
    assert(told.every(a => !/#s=|[?&]p=/.test(a)), `${link}: ${told.join(' ').slice(0, 200)}`);
    if (link === 'Open this play') assert(await page.evaluate(() => state.courtId === 'padel' && state.objects.length === 1), 'the play did not open');
  }
  const meta = await page.evaluate(() => fbq.queue.map(a => [...a].join(' ')));
  await draw(page);
  assert(!(await page.evaluate(() => fbq.queue.map(a => [...a].join(' ')))).some(e => /share/i.test(e)) && !meta.some(e => /share/i.test(e)), 'Meta was told about sharing');
  await ctx.close();
});

// ── What the texts say ───────────────────────────────────────────────────────
const text = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
test('the plans on the homepage: share links are free, and Pro says what it adds', async () => {
  const cards = text('index.html').split('<h3 class="plan-name">').slice(1);
  assert(cards.length === 3, `${cards.length} plans`);
  const [free, pro] = cards.map(c => c.slice(0, c.indexOf('</ul>')));
  assert(/<li>Share a one-step play by link<\/li>/.test(free), 'not in the Free list');
  assert(!/share(able)? (board )?link|share a play/i.test(pro), 'still in the Pro list');
  for (const [what, words] of [['courts', /All 38 courts/], ['saves', /Unlimited saved plays/], ['phases', /Animate your own plays, up to 5 steps/], ['watermark and PDF', /Pictures without the mark, and PDF/]]) assert(words.test(pro), `Pro does not say: ${what}`);
  assert(!/Shareable board links/.test(text('index.html')), 'the account card still lists it');
});

test('nothing says any more that a share link needs Pro', async () => {
  const wrong = [/Shareable board links/i, /Pro users can also generate a live shareable/i, /live link \(Pro\)/i, /Live Board Link \(Pro\)/i, /Pro and Club plans can generate a shareable link/i,
    /pw-feat">Share links/, /one-tap shareable links/i, /unlimited saves and sharing/i, /shareable links/i, /board links are a Pro feature/i, /shareable board links/i, /label: 'Share link'/];
  const files = fs.readdirSync(ROOT, { recursive: true }).filter(f => /\.(html|txt|js|py|json)$/.test(f) && !/node_modules|^\.|^tests/.test(f));
  assert(files.length > 60, `${files.length} files`);
  for (const f of files) for (const w of wrong) assert(!w.test(text(f)), `${f}: ${w}`);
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
      try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
