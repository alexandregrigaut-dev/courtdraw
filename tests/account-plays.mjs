// Saved plays and training sessions between a device and the account: offline
// and online again, two devices, a play deleted on one of them, a read that is
// empty or fails, a device without storage. And a saved play can be updated.
//
// The real app in Chromium and WebKit. The account is simulated by this file's
// own server, so that two browsers can share it. Offline it behaves like the
// real one: a write waits, and a read answers "nothing" from its cache.
//
// Run: node tests/account-plays.mjs [part of a test name]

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
const test = (name, fn) => tests.push({ name, fn });
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const accounts = {};   // account → { id: document }
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'), [, t, who, id] = u.pathname.split('/').map(decodeURIComponent);
  if (t === 't') {
    const docs = accounts[who] ??= {};
    let body = ''; for await (const c of q) body += c;
    if (q.method === 'PUT') docs[id] = JSON.parse(body);
    if (q.method === 'DELETE') delete docs[id];
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end(JSON.stringify(docs));
  }
  const f = path.join(ROOT, u.pathname === '/app' ? 'courtdraw-app.html' : decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

// t_user: who is signed in. t_plan: their plan. t_net: 'off' (no network),
// 'broken' (every read and write fails), 'empty' (a read finds nothing).
const FIREBASE = `
const none = () => ({}), at = (...a) => ({ path: a.filter(x => typeof x === 'string').join('/') }), ls = localStorage;
const user = () => { const u = ls.getItem('t_user'); return u ? { uid: u, email: u + '@example.test', getIdToken: async () => 'x' } : null; };
const net = () => ls.getItem('t_net') || '', waiting = window.__waiting = window.__waiting || [];
window.__net = how => { how ? ls.setItem('t_net', how) : ls.removeItem('t_net'); if (!how) { waiting.splice(0).forEach(f => f()); window.dispatchEvent(new Event('online')); } };
const ready = async () => { if (net() === 'broken') throw new Error('unavailable'); if (net() === 'off') await new Promise(r => waiting.push(r)); };
const url = d => '/t/' + d.path.split('/')[1] + '/' + encodeURIComponent(d.path.split('/').pop());
const told = window.__told = window.__told || [];
window.__signInAs = u => { u ? ls.setItem('t_user', u) : ls.removeItem('t_user'); told.forEach(f => f(user())); };
export const initializeApp = none, getFirestore = none, doc = at, collection = at, arrayUnion = (...a) => a;
export const getAuth = () => ({ get currentUser() { return user(); }, authStateReady: async () => {} });
export const onAuthStateChanged = (a, f) => { told.push(f); setTimeout(() => f(user()), 0); return () => {}; };
export const getDoc = async d => { if (net() === 'broken' || net() === 'off' || ls.getItem('t_noplan')) throw new Error('unavailable'); return { exists: () => true, data: () => ({ plan: ls.getItem('t_plan') || 'pro', username: 'coach_x' }) }; };
export const getDocs = async d => {
  if (net() === 'broken') throw new Error('unavailable');
  const all = net() ? {} : await (await fetch('/t/' + d.path.split('/')[1])).json();
  if (window.__hold) await new Promise(r => { window.__go = r; });
  const docs = Object.keys(all).map(id => ({ id, data: () => all[id] }));
  return { docs, empty: !docs.length, metadata: { fromCache: net() === 'off' }, forEach: f => docs.forEach(f) };
};
export const setDoc = async (d, v) => { if (!d.path.startsWith('userPlays/')) return; await ready(); await fetch(url(d), { method: 'PUT', body: JSON.stringify(v) }); };
export const deleteDoc = async d => { await ready(); await fetch(url(d), { method: 'DELETE' }); };
export const signOut = async () => window.__signInAs(null);
const later = async () => ({});
export const signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;

let browser, _n = 0;
const T0 = 1700000000000;
const play = (name, more) => ({ id: 'id-' + name, name, notes: '', tags: '', rating: 0, courtId: 'football_full', objects: [], tokens: [], phases: [], currentPhase: 0, positions: 2, ts: T0 + name.length, ...more });
const inAccount = (...plays) => Object.fromEntries(plays.map(p => [String(p.id), { id: String(p.id), ts: p.ts, data: JSON.stringify(p) }]));
const KNOWN = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'football_full', cd_board_hint: '1' };
const somebody = (...plays) => { const who = 'coach' + ++_n; accounts[who] = inAccount(...plays); return who; };

// One browser with its own storage: a device.
async function device(who, storage = {}, { full } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  await ctx.route(u => u.origin !== BASE, r => /firebasejs/.test(r.request().url())
    ? r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  await ctx.route(u => u.pathname.startsWith('/.netlify/'), r => r.fulfill({ contentType: 'application/json', body: '{}' }));
  const seed = await ctx.newPage();
  await seed.goto(BASE + '/robots.txt');
  await seed.evaluate(s => { for (const k in s) localStorage.setItem(k, s[k]); }, { ...KNOWN, ...(who ? { t_user: who } : {}), ...storage });
  await seed.close();
  if (full) await ctx.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^courtdraw_/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; });
  await ctx.addInitScript(() => { window.said = []; window.sent = []; addEventListener('DOMContentLoaded', () => new MutationObserver(() => window.said.push(document.getElementById('toast').textContent.trim().replace(/\s+/g, ' '))).observe(document.getElementById('toast'), { childList: true, subtree: true, characterData: true }));
    const push = Array.prototype.push; window.dataLayer = window.dataLayer || []; window.dataLayer.push = function (...a) { window.sent.push(...a.map(x => x && x[1])); return push.apply(this, a); }; });
  return { ctx, page: await visit(ctx) };
}
async function visit(ctx) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);   // the first pages of a browser that has just started are slow
  page.on('dialog', d => d.accept());
  await page.goto(BASE + '/app');
  await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome && window.__signInAs);
  await page.waitForTimeout(350);
  return page;
}
const again = async ({ ctx, page }) => { await page.close(); return visit(ctx); };
const save = async (page, name) => { await page.evaluate(n => { document.getElementById('tactic-name-input').value = n; saveTactic(); }, name); await page.waitForTimeout(100); };
const remove = async (page, name) => { await page.evaluate(n => deleteTactic(state.savedTactics.findIndex(t => t.name === n)), name); await page.waitForTimeout(100); };
const net = async (page, how) => { await page.evaluate(h => window.__net(h), how); await page.waitForTimeout(250); };
const shown = page => page.evaluate(() => state.savedTactics.map(t => t.name).sort());
const kept = (page, who) => page.evaluate(k => (JSON.parse(localStorage.getItem(k)) || []).map(t => t.name).sort(), 'courtdraw_tactics_' + (who || 'guest'));
const theirs = who => Object.values(accounts[who]).map(d => d.data).filter(d => d[0] === '{').map(d => JSON.parse(d).name).sort();
const arrow = page => page.evaluate(() => { state.objects.push({ type: 'arrow', color: '#ef4444', lineWidth: 3, x1: 100, y1: 100, x2: 400, y2: 100 }); saveCurrentPhase(); redrawAll(); });
const openIt = async (page, name) => { await page.evaluate(n => loadTactic(state.savedTactics.findIndex(t => t.name === n)), name); await page.waitForTimeout(400); };
const press = async (page, words) => { await page.locator('.modal-backdrop.open button', { hasText: words }).click(); await page.waitForTimeout(150); };

// ── Updating a play ─────────────────────────────────────────────────────────
test('Update keeps the play, its name, notes and tags, and costs no free save', async () => {
  const who = somebody(play('Corner 1', { notes: 'far post', tags: 'u14', rating: 4 }), play('b'), play('cc'));
  const { ctx, page } = await device(who, { t_plan: 'free' });
  await openIt(page, 'Corner 1'); await arrow(page);
  await page.evaluate(() => openSaveDialog());
  same(await page.evaluate(() => [...document.querySelectorAll('#modal-save-quick button')].map(b => b.textContent.trim().replace(/\s+/g, ' ')).filter(t => /Update|Save/.test(t))), ['Update “Corner 1”', 'Save as new'], 'the buttons');
  await press(page, 'Update');
  const got = await page.evaluate(() => state.savedTactics.filter(t => t.name === 'Corner 1').map(t => [t.id, t.notes, t.tags, t.rating, t.objects.length, t.ts > 1700000000100]));
  same(got, [['id-Corner 1', 'far post', 'u14', 4, 1, true]], 'the play'); same((await shown(page)).length, 3, 'plays');
  same([JSON.parse(accounts[who]['id-Corner 1'].data).objects.length, Object.keys(accounts[who]).length], [1, 3], 'in the account');
  same(await page.evaluate(() => document.getElementById('modal-paywall').classList.contains('open')), false, 'asked to pay');
  same(await page.evaluate(() => window.said.at(-1)), '"Corner 1" updated!', 'said');
  await ctx.close();
});
test('Save as new makes a second play, and that one is then open', async () => {
  const { ctx, page } = await device(somebody(play('a')));
  await openIt(page, 'a'); await arrow(page); await page.evaluate(() => openSaveDialog()); await page.fill('#tactic-name-quick', 'b'); await press(page, 'Save as new');
  same(await shown(page), ['a', 'b'], 'plays'); same(await page.evaluate(() => state.savedTactics.map(t => t.objects.length)), [0, 1], 'the first one is as it was');
  await page.evaluate(() => openSaveDialog()); same(await page.evaluate(() => document.querySelector('#modal-save-quick .save-update').textContent.trim()), 'Update “b”', 'offered');
  await ctx.close();
});
test('whoever is quick with the name keeps the field, the window does not take the focus back', async () => {
  const { ctx, page } = await device(somebody(play('a')));
  await openIt(page, 'a'); await arrow(page);
  await page.evaluate(() => { openSaveDialog(); document.getElementById('tactic-name-quick').focus(); });
  await page.waitForTimeout(250); await page.keyboard.type('b');
  same(await page.inputValue('#tactic-name-quick'), 'b', 'the name');
  // Closed and opened at once: the hidden field may still count as the one in use.
  await page.evaluate(() => { closeModal('modal-save-quick'); openSaveDialog(); });
  await page.waitForFunction(() => document.activeElement.className === 'save-update', null, { timeout: 4000 }).catch(() => {});   // a busy machine takes its time
  await page.waitForTimeout(250);
  same(await page.evaluate(() => document.activeElement.className), 'save-update', 'the focus of somebody who does nothing');
  await ctx.close();
});
test('the window with notes offers Update too: what was typed is taken, the rest stays', async () => {
  const { ctx, page } = await device(somebody(play('a', { notes: 'old', tags: 'press' })));
  await openIt(page, 'a'); await page.evaluate(() => openSaveDialogFull()); await page.fill('#tactic-notes-input', 'new note'); await press(page, 'Update “a”');
  same(await page.evaluate(() => state.savedTactics.map(t => [t.name, t.notes, t.tags])), [['a', 'new note', 'press']], 'the play'); await ctx.close();
});
test('Update is not offered once the board is another one', async () => {
  const { ctx, page } = await device(somebody(play('a')));
  const offered = () => page.evaluate(() => { openSaveDialog(); const b = document.querySelector('#modal-save-quick .save-update'), v = !!b && b.checkVisibility(); closeModal('modal-save-quick'); return v; });
  same(await offered(), false, 'before any play');
  for (const [what, how] of [['clearing', () => clearBoard()], ['another court', () => switchCourt('futsal', false)], ['a library play', () => loadCommunityPlay(TACTICS_LIBRARY[0])], ['deleting the play', () => deleteTactic(0)]]) {
    await openIt(page, 'a'); same(await offered(), true, 'after opening it'); await page.evaluate(how).catch(e => { throw new Error(`${what}: ${e.message.split('\n')[0]}`); }); await page.waitForTimeout(400); same(await offered(), false, `after ${what}`);
  }
  await ctx.close();
});
test('the open play is still known after the page was closed with a drawing on it', async () => {
  const d = await device(somebody(play('a'))); await openIt(d.page, 'a'); await arrow(d.page); await d.page.evaluate(() => saveBoardDraft());
  const page = await again(d); await page.waitForTimeout(400); await page.evaluate(() => { if (!state.objects.length) applyBoardDraft(readBoardDrafts()[0]); });
  same(await page.evaluate(() => [state.objects.length, state.openPlay?.id]), [1, 'id-a'], 'the board'); await d.ctx.close();
});

// ── Offline ─────────────────────────────────────────────────────────────────
test('what was saved, updated and deleted offline reaches the account when the network is back', async () => {
  for (const how of ['the same page', 'a new visit']) {
    const who = somebody(play('a'), play('bb')), d = await device(who); let { page } = d;
    await net(page, 'off'); await save(page, 'new'); await remove(page, 'a'); await openIt(page, 'bb'); await arrow(page); await page.evaluate(() => saveTactic(true));
    same(theirs(who), ['a', 'bb'], 'sent without a network'); same(await shown(page), ['bb', 'new'], 'on the device');
    if (how === 'a new visit') { await page.close(); const p = await d.ctx.newPage(); await p.goto(BASE + '/robots.txt'); await p.evaluate(() => localStorage.removeItem('t_net')); await p.close(); page = await visit(d.ctx); } else await net(page, '');
    await page.waitForTimeout(250); same(theirs(who), ['bb', 'new'], `${how}: in the account`); same(JSON.parse(accounts[who]['id-bb'].data).objects.length, 1, `${how}: the update`);
    same([await shown(page), await kept(page, who)], [['bb', 'new'], ['bb', 'new']], how);
    same(await page.evaluate(w => localStorage.getItem('courtdraw_unsent_' + w), who), '{}', `${how}: still waiting`);
    await d.ctx.close();
  }
});
test('a write that fails is tried again on the next visit', async () => {
  const who = somebody(play('a')), d = await device(who); await net(d.page, 'broken'); await save(d.page, 'new'); same(theirs(who), ['a'], 'failed');
  await d.page.evaluate(() => localStorage.removeItem('t_net')); const page = await again(d); same(theirs(who), ['a', 'new'], 'in the account'); same(await shown(page), ['a', 'new'], 'here'); await d.ctx.close();
});
test('a save made before this list existed is not taken for a deleted play', async () => {
  const who = somebody(play('a')), { ctx, page } = await device(who, { ['courtdraw_fs_migrated_coach' + _n]: '1', ['courtdraw_tactics_coach' + _n]: JSON.stringify([play('a'), play('never sent')]) });
  same([await shown(page), theirs(who)], [['a', 'never sent'], ['a', 'never sent']], 'plays'); await ctx.close();
});

// ── Two devices ─────────────────────────────────────────────────────────────
test('two devices: a new play and the newer version arrive on the other one', async () => {
  const who = somebody(play('a')), one = await device(who), two = await device(who);
  await save(one.page, 'new'); await openIt(one.page, 'a'); await arrow(one.page); await one.page.evaluate(() => saveTactic(true)); await one.page.waitForTimeout(100);
  const page = await again(two); same(await shown(page), ['a', 'new'], 'on the second'); same(await page.evaluate(() => state.savedTactics.find(t => t.name === 'a').objects.length), 1, 'the version'); await one.ctx.close(); await two.ctx.close();
});
test('an older update that waited offline does not replace a newer one', async () => {
  const who = somebody(play('a')), one = await device(who), two = await device(who);
  await net(one.page, 'broken'); await openIt(one.page, 'a'); await arrow(one.page); await one.page.evaluate(() => saveTactic(true));
  await openIt(two.page, 'a'); await arrow(two.page); await arrow(two.page); await two.page.waitForTimeout(20); await two.page.evaluate(() => saveTactic(true)); await two.page.waitForTimeout(100);
  await net(one.page, ''); same(JSON.parse(accounts[who]['id-a'].data).objects.length, 2, 'in the account'); same(await one.page.evaluate(() => state.savedTactics[0].objects.length), 2, 'on the first'); await one.ctx.close(); await two.ctx.close();
});
test('a play deleted on one device goes from the other, and never comes back from there', async () => {
  const who = somebody(play('a'), play('bb')), one = await device(who), two = await device(who);
  await remove(one.page, 'a'); const page = await again(two); same([await shown(page), await kept(page, who)], [['bb'], ['bb']], 'on the second');
  await save(page, 'new'); const back = await again({ ctx: two.ctx, page }); same([await shown(back), theirs(who)], [['bb', 'new'], ['bb', 'new']], 'after another visit'); await one.ctx.close(); await two.ctx.close();
});
test('a play changed on one device after the other deleted it offline is kept', async () => {
  const who = somebody(play('a'), play('bb')), one = await device(who), two = await device(who);
  await net(one.page, 'broken'); await remove(one.page, 'a'); await openIt(two.page, 'a'); await arrow(two.page); await two.page.waitForTimeout(20); await two.page.evaluate(() => saveTactic(true)); await two.page.waitForTimeout(100);
  await net(one.page, ''); same([await shown(one.page), theirs(who)], [['a', 'bb'], ['a', 'bb']], 'plays'); await one.ctx.close(); await two.ctx.close();
});

// ── Reads that must delete nothing ──────────────────────────────────────────
for (const how of ['empty', 'broken', 'off']) test(`a read that is ${how} deletes nothing`, async () => {
  const who = somebody(play('a'), play('bb')), d = await device(who); same(await shown(d.page), ['a', 'bb'], 'first visit');
  await d.page.evaluate(h => localStorage.setItem('t_net', h), how); const page = await again(d); same([await shown(page), await kept(page, who), theirs(who)], [['a', 'bb'], ['a', 'bb'], ['a', 'bb']], 'plays'); await d.ctx.close();
});
test('an account that has other plays than this device deletes nothing on the first visit', async () => {
  const who = somebody(play('cloud')), { ctx, page } = await device(who, { ['courtdraw_tactics_coach' + _n]: JSON.stringify([play('here')]) });
  same([await shown(page), theirs(who)], [['cloud', 'here'], ['cloud', 'here']], 'plays'); await ctx.close();
});
test('a play saved while the account is being read stays, and one deleted meanwhile stays away', async () => {
  const who = somebody(play('a'), play('bb')), { ctx, page } = await device(who);
  await page.evaluate(w => { window.__hold = true; window.__syncPlaysFromFirestore(w); }, who); await page.waitForTimeout(150); await save(page, 'new'); await remove(page, 'a'); await page.evaluate(() => { window.__hold = false; window.__go(); }); await page.waitForTimeout(250);
  same([await shown(page), theirs(who)], [['bb', 'new'], ['bb', 'new']], 'plays'); await ctx.close();
});

test('an early play or session without an id is not lost when others arrive', async () => {
  const old = play('early'); delete old.id; const { ctx, page } = await device(somebody(play('cloud')), { ['courtdraw_tactics_coach' + _n]: JSON.stringify([old]), ['courtdraw_sessions_coach' + _n]: '[{"name":"Early","plays":[]}]' });
  same([await shown(page), await sessions(page)], [['cloud', 'early'], ['Early']], 'here'); await ctx.close();
});

// ── Guests ──────────────────────────────────────────────────────────────────
test("a guest's plays reach the account at sign-in, also when this device was here before", async () => {
  const who = somebody(play('a')), { ctx, page } = await device(null, { ['courtdraw_fs_migrated_coach' + _n]: '1', courtdraw_tactics_guest: JSON.stringify([play('guest')]) });
  same(await shown(page), ['guest'], 'before'); await page.evaluate(w => window.__signInAs(w), who); await page.waitForTimeout(350); same([await shown(page), theirs(who)], [['a', 'guest'], ['a', 'guest']], 'after'); await ctx.close();
});
test("the account's plays arrive even when the plan cannot be read", async () => {
  const { ctx, page } = await device(somebody(play('a')), { t_noplan: '1' }); same(await shown(page), ['a'], 'plays'); await ctx.close();
});
test("a guest's first save says once where the play is, with a way to an account", async () => {
  const { ctx, page } = await device(null); await arrow(page); await save(page, 'one'); await page.waitForTimeout(1600);
  const note = () => page.evaluate(() => window.said.filter(t => t.includes('Saved on this device. A free account keeps your plays on every device')).length > 0);
  same(await note(), true, `said: ${await page.evaluate(() => window.said.join(' | '))}`); same(await page.evaluate(() => [document.querySelector('#toast .toast-cta, #toast #toast-cta-btn')?.textContent.trim(), document.querySelectorAll('.modal-backdrop.open').length]), ['Sign in', 0], 'the way');
  await page.evaluate(() => { window.said = []; }); await save(page, 'two'); await page.waitForTimeout(1600); same(await note(), false, 'said twice'); await ctx.close();
});

// ── A device without storage ────────────────────────────────────────────────
test('storage is full: the account still gets the play, and the coach is told', async () => {
  const who = somebody(play('a')), { ctx, page } = await device(who, {}, { full: true }); await save(page, 'new'); await page.waitForTimeout(300);
  same(theirs(who), ['a', 'new'], 'in the account'); same(await page.evaluate(() => window.said.at(-1)), '"new" is saved in your account. This device has no room left, so it is not kept here.', 'said'); same(await page.evaluate(() => window.sent.filter(x => x === 'play_saved').length), 1, 'counted'); await ctx.close();
});
test('storage is full for a guest: nothing is called saved', async () => {
  const { ctx, page } = await device(null, {}, { full: true }); await arrow(page); await save(page, 'new'); await page.waitForTimeout(1500); const said = await page.evaluate(() => window.said.join(' | '));
  same([/not saved/i.test(said), /saved!|Saved on this device/.test(said), await page.evaluate(() => window.sent.filter(x => x === 'play_saved').length), await page.evaluate(() => state.objects.length)], [true, false, 0, 1], said); await ctx.close();
});

// ── Training sessions ───────────────────────────────────────────────────────
const plan = async (page, name, i = null) => { await page.evaluate(([n, i]) => { _sessionEditIdx = i; document.getElementById('session-name-input').value = n; _sessionDraft = { name: n, plays: [{ tacticId: 'id-a', duration: 10 }] }; saveSessionDraft(); }, [name, i]); await page.waitForTimeout(120); };
const sessions = page => page.evaluate(() => state.savedSessions.map(s => s.name).sort());
test('training sessions: new, changed and deleted ones arrive on the other device', async () => {
  const who = somebody(play('a')), one = await device(who); let two = await device(who);
  await plan(one.page, 'Monday'); await plan(one.page, 'Friday'); two.page = await again(two); same(await sessions(two.page), ['Friday', 'Monday'], 'new'); same(await shown(two.page), ['a'], 'a session is not a play');
  await plan(two.page, 'Tuesday', await two.page.evaluate(() => state.savedSessions.findIndex(s => s.name === 'Monday'))); one.page = await again(one); same(await sessions(one.page), ['Friday', 'Tuesday'], 'changed');
  await one.page.evaluate(() => deleteSession(state.savedSessions.findIndex(s => s.name === 'Friday'))); await one.page.waitForTimeout(120); two.page = await again(two); same(await sessions(two.page), ['Tuesday'], 'deleted'); await one.ctx.close(); await two.ctx.close();
});
test('sessions planned before this, or offline, are sent as well', async () => {
  const who = somebody(play('a')), d = await device(who, { ['courtdraw_sessions_coach' + _n]: JSON.stringify([{ id: 5, name: 'Old', plays: [], ts: 5 }]) });
  await net(d.page, 'off'); await plan(d.page, 'Offline'); await net(d.page, ''); const two = await device(who); same(await sessions(two.page), ['Offline', 'Old'], 'on the other device'); await d.ctx.close(); await two.ctx.close();
});
test('when Pro has ended, every play and every training of the account is still there, also on a new device', async () => {
  const plays = ['a', 'bb', 'ccc', 'dddd', 'eeeee'].map(n => play(n)), who = somebody(...plays), session = n => ({ id: n, ts: T0 + n, name: 'Training ' + n, plays: [{ kind: 'warmup', name: 'Warm-up', duration: 10 }] });
  for (const n of [1, 2, 3]) accounts[who]['session-' + n] = { id: 'session-' + n, ts: T0 + n, data: 'session-' + JSON.stringify(session(n)) };
  const before = JSON.stringify(accounts[who]), { ctx, page } = await device(who, { t_plan: 'free' }); await page.waitForFunction(() => state.savedTactics.length === 5 && state.savedSessions.length === 3);
  await page.evaluate(() => loadTactic(3)); await page.waitForTimeout(500); same(await page.evaluate(() => [state.openPlay.name, state.isPro]), ['dddd', false], 'a play does not open'); same(JSON.stringify(accounts[who]) === before, true, 'the account was not touched'); await ctx.close();
});

test('an app version from before sees no session among the plays', async () => {
  const who = somebody(play('a')), { ctx, page } = await device(who); await plan(page, 'Monday'); const docs = Object.values(accounts[who]); same(docs.length, 2, 'documents');
  same(docs.map(d => { try { return JSON.parse(d.data).name; } catch { return null; } }).filter(Boolean), ['a'], 'readable as plays'); same(docs.every(d => Object.keys(d).sort().join() === 'data,id,ts' && typeof d.ts === 'number'), true, 'the shape'); await ctx.close();
});

// ── The printed page ────────────────────────────────────────────────────────
test('the PDF of the board carries the name and the notes of the open play', async () => {
  const { ctx, page } = await device(somebody(play('Corner 1', { notes: 'Far post first' })));
  const printed = () => page.evaluate(async () => { let got; const real = window.printPlays; window.printPlays = async (title, pages) => { got = [title, (await pages()).map(p => [p.name ?? null, p.notes || null])]; }; await exportPDF(); await new Promise(r => setTimeout(r, 300)); window.printPlays = real; return got[1]; });
  same(await printed(), [[null, null]], 'no play open'); await openIt(page, 'Corner 1'); same(await printed(), [['Corner 1', 'Far post first']], 'with the play'); await ctx.close();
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
      try { await tried(t, engine, browser); passed++; console.log(`  ✓ [${engine}] ${t.name}`); }
      catch (e) { failed++; console.log(`  ✗ [${engine}] ${t.name}\n      ${e.message}`); }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
