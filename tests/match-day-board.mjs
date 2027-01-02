// Match Day, the way to the board: "Draw a play for this team" puts the players on
// the real board as they stand in step 2, and nobody on top of another. The real
// page and the real board in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/match-day-board.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GAMES, SPORTS, onBoard, onPage, spotsOf } from '../match-day/teams.mjs';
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
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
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

const ALL = Object.entries(GAMES).flatMap(([game, { formations }]) => Object.keys(formations).map(formation => ({ game, formation })));
const viewOf = game => SPORTS[GAMES[game].sport].view, keeperIn = game => SPORTS[GAMES[game].sport].keeper;
async function open(b, [width, height]) {
  const phone = Math.min(width, height) < 1000, ctx = await b.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), pwa_banner_dismissed: '1', cd_welcomed: '1', courtdraw_matchday_dismissed: '1' });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  return { ctx, p };
}
// The players on the board, in px on the screen, and the pitch under them.
async function board(p, count) {
  await p.waitForFunction(n => location.pathname === '/app' && !location.search && document.querySelectorAll('.player-token.team-blue').length === n, count);
  // Turned for a phone held upright, the board needs a moment.
  await p.waitForFunction(() => { const now = JSON.stringify([...document.querySelectorAll('.player-token')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width]; })); const still = window.lastSeen === now; window.lastSeen = now; return still; }, null, { polling: 80 });
  return p.evaluate(() => {
    const box = r => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, d: r.width });
    return { up: state.portraitRotated, men: [...document.querySelectorAll('.player-token.team-blue')].map(e => ({ pos: e.textContent.trim(), ...box(e.getBoundingClientRect()) })), pitch: box(document.querySelectorAll('#court-svg rect')[1].getBoundingClientRect()) };
  });
}
// How far from our own goal, and how far from the left of the team, in parts of the pitch.
const place = ({ x, y }, { left, right, top, bottom }, up, sport) => {
  const h = (x - left) / (right - left), v = (y - top) / (bottom - top);
  return up ? [1 - v, h] : SPORTS[sport].view ? [h, v] : [1 - h, 1 - v];
};

test('the board gets the places of step 2, turned half round when it stands upright', () => {
  for (const s of ALL) spotsOf(s).forEach(spot => {
    const [x, y] = onBoard(s.game, spot, false), up = onBoard(s.game, spot, true), page = onPage(s.game, spot), what = `${s.game} ${s.formation} ${spot[0]}`;
    const view = viewOf(s.game); if (!view) return assert(x === spot[1] / 1000 && y === spot[2] / 600 && `${up}` === `${[x, y]}`, `${what}: basketball stands right as it is`);
    assert(Math.abs(up[0] + x - 1) < 1e-9 && Math.abs(up[1] + y - 1) < 1e-9, `${what}: not turned`);
    assert(Math.abs((view.top - x * 1000) / view.height * 100 - page.top) < 0.01 && Math.abs((y * 600 - view.left) / view.width * 100 - page.left) < 0.01, `${what}: another place than in step 2`);
  });
});

for (const [name, sizes] of [['upright', [[375, 667], [390, 664], [820, 1180]]], ['on its side', [[667, 375], [844, 390], [1180, 820]]]])
  test(`every formation, ${name}: nobody touches another, our goal is where it belongs, the goalkeeper stands in front of the line`, async b => {
    await Promise.all(sizes.map(async size => {
      const { ctx, p } = await open(b, size);
      for (const s of ALL) {
        // The way of the app; the button of the page is in the next test.
        await p.goto('about:blank'); await p.goto(`${BASE}/match-day/#board=${s.game},${s.formation}`);
        const what = `${size.join(' x ')}, ${s.game} ${s.formation}`, { up, men, pitch } = await board(p, spotsOf(s).length); assert(up === (name === 'upright'), `${what}: the board stands ${up ? 'upright' : 'on its side'}`);
        men.forEach((a, i) => men.slice(0, i).forEach(c => { const gap = Math.hypot(a.x - c.x, a.y - c.y) - (a.d + c.d) / 2; assert(gap >= 8, `${what}: ${gap.toFixed(1)} px between ${c.pos} and ${a.pos}`); }));
        for (const m of men) assert(m.left >= pitch.left - 1 && m.right <= pitch.right + 1 && m.top >= pitch.top - 1 && m.bottom <= pitch.bottom + 1, `${what}: ${m.pos} is not on the pitch`);
        if (!viewOf(s.game)) continue;
        if (SPORTS[GAMES[s.game].sport].sets) { const [server, , front] = men; assert(server.pos === 'P1' && front.pos === 'P3' && (up ? server.y - front.y : front.x - server.x) > 50, `${what}: the net is at the wrong end`); continue; }
        if (SPORTS[GAMES[s.game].sport].front) { const [row, rest] = [men.slice(0, 3), men.slice(3)]; assert(row.map(m => m.pos).join() === '1,2,3' && row.every(f => rest.every(m => (up ? m.y > f.y : m.x < f.x))), `${what}: the front row is not in front`); continue; }
        const [keeper, ...others] = men; assert(keeper.pos === 'GK' && others.every(m => (up ? m.y < keeper.y : m.x > keeper.x)), `${what}: our goal is at the wrong end`);
        assert((up ? pitch.bottom - keeper.bottom : keeper.left - pitch.left) >= 2, `${what}: the goalkeeper is on the line`);
      }
      await ctx.close();
    }));
  }, 'browser');

test('from step 2 to the board: every player is on the same place of the pitch, left is left and right is right', async b => {
  for (const [size, up] of [[[390, 844], true], [[820, 1180], true], [[844, 390], false]]) for (const [game, formation] of [['9v9', '3-2-3'], ['11v11', '5-3-2'], ['5v5', ''], ...(size[0] === 390 ? [['football_5v5', '2-2'], ['futsal', '1-2-1'], ['handball', ''], ['netball', ''], ['hockey_7v7', '3-2-1'], ['lacrosse', ''], ['water_polo', ''], ['floorball', ''], ['ice_hockey', ''], ['rugby_15', ''], ['rugby_10', ''], ['rugby_7', '']] : [])]) {
    const { ctx, p } = await open(b, size), what = `${size.join(' x ')}, ${game} ${formation}`, sport = GAMES[game].sport; await p.goto(`${BASE}/match-day/?sport=${sport}`);
    await p.fill('#names', Array.from({ length: 14 }, (_, i) => `P${i + 1}`).join('\n')); if (GAMES[game].size) await p.locator(`[name="size"][value="${game}"]`).evaluate(e => e.click());
    await p.click('#bar [data-go="line-up"]'); if (formation) await p.selectOption('#formation', formation);
    const page = await p.evaluate(sport => { const box = r => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }); return { pitch: box(document.querySelectorAll(`.court svg[data-sport="${sport}"] rect`)[1].getBoundingClientRect()), men: [...document.querySelectorAll('#men button')].map(e => ({ pos: e.firstChild.textContent, ...box(e.firstChild.getBoundingClientRect()) })) }; }, sport);
    await p.click('#bar [data-go="plan"]'); await p.click('#to-board'); const there = await board(p, page.men.length); assert(there.up === up, `${what}: the board stands the other way`);
    there.men.forEach((m, i) => { const was = place(page.men[i], page.pitch, true, sport), is = place(m, there.pitch, up, sport); assert(m.pos === page.men[i].pos && was.every((v, k) => Math.abs(v - is[k]) < 0.035), `${what}: ${m.pos} was at ${was.map(v => v.toFixed(2))} and is at ${is.map(v => v.toFixed(2))}`); });
    await ctx.close();
  }
}, 'browser');

const only = process.argv[2];
let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only));
const report = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n').slice(0, 3).join(' ').slice(0, 600)}`); };
for (const t of run.filter(t => !t.only)) try { await t.fn(); report(1, t.name); } catch (e) { report(0, t.name, e); }
for (const engine of run.some(t => t.only) ? (process.env.ENGINES || 'chromium,webkit').split(',') : []) {
  let b;
  try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) { report(0, engine, e); } else console.log(`  – ${engine} is not here`); continue; }
  for (const t of run.filter(t => t.only)) try { await tried(t, engine, b, b, engine); report(1, `${engine}: ${t.name}`); } catch (e) { report(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
