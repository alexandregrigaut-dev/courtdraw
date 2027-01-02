// Match Day as an app on the home screen: its address and files, the offer on
// phones and tablets, the page /install, the line-up that comes along, the way to
// the board from another address, what is counted, and no connection.
//
// Both addresses are played from this folder, with the rules of netlify.toml.
//
// Run: node tests/match-day-app.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GAMES, MOST, fresh, setFormation, setGame, setNote, setText, setTime } from '../match-day/teams.mjs';
import { possibleChanges } from '../match-day/plan.mjs';
import { schedule, swapInBlock } from '../match-day/schedule.mjs';
import { markOf, packTeam, unpackTeam } from '../match-day/carry.mjs';
import * as H from '../match-day/past.mjs';
import { deviceOf, stepsFor } from '../match-day/install.mjs';
import { files } from '../scripts/match-day-page.mjs';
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
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

// ── Netlify: the first rule that matches ─────────────────────────────────────
const RULES = read('netlify.toml').replace(/^\s*#.*$/gm, '').split('[[redirects]]').slice(1).map(x => x.split(/^\[/m)[0]).map(x => {
  const get = k => new RegExp(`^\\s*${k}\\s*=\\s*"?([^"\\n]*?)"?\\s*$`, 'm').exec(x)?.[1];
  return { from: get('from'), to: get('to'), status: +(get('status') ?? 301), force: get('force') === 'true' };
});
const APP = 'https://matchday.courtdraw.app', SITE = 'https://courtdraw.app';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const fileAt = p => { const f = path.join(ROOT, p.endsWith('/') ? `${p}index.html` : p); return f.startsWith(ROOT) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : null; };
function serve(address) {
  const { origin, pathname } = new URL(address);
  for (const rule of RULES) {
    const full = /^https?:/.test(rule.from), from = full ? new URL(rule.from) : { origin, pathname: rule.from };
    if (from.origin !== origin) continue;
    const star = from.pathname.endsWith('/*') ? from.pathname.slice(0, -1) : null, rest = star !== null && pathname.startsWith(star) ? pathname.slice(star.length) : null;
    if (from.pathname !== pathname && rest === null) continue;
    if (!rule.force && fileAt(pathname)) break;
    const to = rule.to.replace(':splat', rest ?? '');
    if (rule.status !== 200) return { status: rule.status, to };
    return { status: fileAt(to) ? 200 : 404, file: fileAt(to) };
  }
  return { status: fileAt(pathname) ? 200 : 404, file: fileAt(pathname) };
}
const fileOf = address => { const x = serve(address); return x.to ? `${x.status} ${x.to}` : x.file && path.relative(ROOT, x.file); };

test('the address of the app has what the app needs, and nothing else of the site', () => {
  for (const [at, want] of [['/', 'match-day/app/index.html'], ['/install', 'match-day/app/install.html'], ['/manifest.json', 'match-day/app/manifest.json'], ['/sw.js', 'match-day/app/sw.js'], ['/icons/icon-v2-192.png', 'match-day/app/icons/icon-v2-192.png'], ['/icons/icon-192.png', 'match-day/app/icons/icon-192.png'], ['/src/privacy-choice.js', 'src/privacy-choice.js'],
    ['/privacy', '302 https://courtdraw.app/privacy'], ['/match-chart', '302 https://courtdraw.app/match-chart'], ['/app', '302 https://courtdraw.app/app'], ['/match-day/', '302 https://courtdraw.app/match-day/'], ['/login.html', '302 https://courtdraw.app/login.html']]) same(fileOf(APP + at), want, at);
  for (const [at, want] of [['/', 'index.html'], ['/sw.js', 'sw.js'], ['/manifest.json', 'manifest.json'], ['/match-day/', 'match-day/index.html'], ['/match-day', '301 /match-day/'], ['/install', null]]) same(fileOf(SITE + at), want, `courtdraw.app${at}`);
});

const sizeOf = f => { const b = fs.readFileSync(path.join(ROOT, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const ICONS = 'match-day/app/icons', SIZES = [['icon-v2-192.png', 192], ['icon-v2-512.png', 512], ['maskable-v2-512.png', 512], ['apple-touch-icon-v2.png', 180], ['favicon-v2-32.png', 32]];
test('the manifest is one of its own, and the icons have new names; the first names give the same pictures', () => {
  const m = JSON.parse(read('match-day/app/manifest.json')); same([m.id, m.start_url, m.scope, m.display, m.name, m.short_name], ['/', '/', '/', 'standalone', 'Match Day', 'Match Day'], 'manifest');
  for (const i of m.icons) { same(sizeOf(serve(APP + i.src).file.slice(ROOT.length + 1)).join('x'), i.sizes, i.src); assert(i.src.includes('-v2'), `${i.src} is a name that phones know already`); }
  same(m.icons.map(i => i.purpose), ['any', 'any', 'maskable'], 'purposes'); for (const [f, size] of SIZES) same(sizeOf(`${ICONS}/${f}`), [size, size], f);
  for (const f of ['icon-v2.svg', ...SIZES.map(s => s[0])]) assert(fs.readFileSync(path.join(ROOT, ICONS, f)).equals(fs.readFileSync(path.join(ROOT, ICONS, f.replace('-v2', '')))), `${f.replace('-v2', '')} shows another picture`);
  for (const [f, text] of files(ROOT)) { const asked = text.match(/\/icons\/[\w.-]+/g); assert(asked.length > 3 && asked.every(x => x.includes('-v2')), `${f} asks for ${asked.filter(x => !x.includes('-v2'))}`); assert(!text.includes('/assets/icons/'), `${f} shows the icon of CourtDraw`);
    const shown = [...text.matchAll(/<img src="[^"]*\/icons\/([\w.-]+)" alt="" width="(\d+)"/g)].map(m => `${m[1]} ${m[2]}`); same(shown, ['small-v2.svg 34', ...(f.endsWith('install.html') ? ['icon-v2.svg 96'] : [])], `${f}: the small one beside the name, the large one on the help`); }
});
test('the logo is not the one of CourtDraw, has the court at the same place, and needs no font', () => {
  const ours = read('assets/icons/icon.svg'), blue = ours.match(/#[0-9a-f]{6}/g).filter(c => c !== '#ffffff'); assert(blue.length >= 2, blue.join());
  for (const f of ['icon-v2.svg', 'small-v2.svg']) { const svg = read(`${ICONS}/${f}`); assert(svg.includes('fill="#16a34a"') && !blue.some(c => svg.includes(c)) && !/<text|font/.test(svg), f); }
  const court = '<rect x="36" y="154" width="440" height="204" rx="2"'; for (const f of ['assets/icons/icon.svg', `${ICONS}/icon-v2.svg`, `${ICONS}/small-v2.svg`, 'assets/tools/match-chart-small.svg']) assert(read(f).includes(court), `${f}: the court has another size or place`);
});
test('every size is made from the same drawing', async b => {
  const p = await b.newPage(); const data = (f, type) => `data:${type};base64,${fs.readFileSync(path.join(ROOT, ICONS, f)).toString('base64')}`;
  for (const [f, size] of SIZES) {
    const room = f.startsWith('maskable') ? 0.1 : 0, whole = /maskable|apple/.test(f);
    // How far the picture is from the drawing, in parts of 255, and its corner.
    const got = await p.evaluate(async ([png, svg, size, room, whole]) => {
      const pixels = async draw => { const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), x = c.getContext('2d'); await draw(x); return x.getImageData(0, 0, size, size).data; }, image = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
      const a = await pixels(async x => x.drawImage(await image(png), 0, 0)), d = await pixels(async x => { if (whole) { x.fillStyle = '#16a34a'; x.fillRect(0, 0, size, size); } const inner = Math.round(size * (1 - room * 2)), at = (size - inner) / 2; x.drawImage(await image(svg), at, at, inner, inner); });
      let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - d[i]); return { off: sum / a.length, corner: [...a.slice(0, 4)] };
    }, [data(f, 'image/png'), data(f.startsWith('favicon') ? 'small-v2.svg' : 'icon-v2.svg', 'image/svg+xml'), size, room, whole]);
    assert(got.off < 4, `${f} is ${got.off.toFixed(1)} away from the drawing: run node scripts/match-day-icons.mjs`); same(got.corner, whole ? [22, 163, 74, 255] : [0, 0, 0, 0], `${f}, its corner`);
  }
  await p.close();
}, 'browser');

test('the pages are up to date; the one for visitors and Google is still the same address', () => {
  for (const [f, text] of files(ROOT)) assert(read(f) === text, `${f} is old: run node scripts/match-day-page.mjs`);
  const site = read('match-day/index.html'), app = read('match-day/app/index.html'), install = read('match-day/app/install.html');
  assert(!/rel="manifest"|noindex|apple-mobile/.test(site) && /<title>Free Substitution Planner/.test(site), 'the page of the site has changed');
  for (const x of [site, app]) assert(x.includes('<link rel="canonical" href="https://courtdraw.app/match-day/" />'), 'canonical'); assert(/noindex/.test(install), 'the help is for Google');
  assert(/rel="manifest" href="\/manifest\.json\?match-day"/.test(app) && !/<link rel="manifest"/.test(install), 'manifest'); assert(!/data-meta/.test(app + install), 'the pixel');
  assert(!/(href|src)="\/(?!manifest|icons\/|src\/privacy-choice|")[^"]/.test(app + install), 'a link that is not at home in the app');
  const kept = /const KEPT = \[\.\.\.ASKED_FIRST, (.*)\]/.exec(read('match-day/app/sw.js'))[1].match(/'[^']+'/g).map(x => x.slice(1, -1)); for (const f of kept) assert(serve(APP + f).status === 200, `${f} is kept but not there`);
});

// ── A line-up as text ────────────────────────────────────────────────────────
const ALL = ['Max', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Zoe', 'Finn', 'Ruby', 'Jack', 'Isla', 'Theo', 'Lily', 'Oscar', 'Emma', 'Hugo', 'Ella', 'Alexander', 'Charlotte', 'Benjamin', 'Tom', 'Kim', 'Bo'];
const team = (game, count, names = ALL) => setText(setGame(fresh(), game), names.slice(0, count).join('\n'));
const sorted = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
test('a line-up comes along complete: unfinished ones, wishes, changes by hand, odd names; a broken one is nothing', () => {
  let seed = 5; const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 200; i++) {
    const game = Object.keys(GAMES)[i % Object.keys(GAMES).length], periods = 1 + pick(4), minutes = 4 + pick(40), can = possibleChanges(periods, minutes);
    let s = setTime(team(game, 1 + pick(MOST), pick(3) ? ALL : ['7 Zoé', 'Árpád', '李雷', '👟 Bo', 'O\'Neil', 'Leo', 'Leo', '', '  Kim ', '<b>', ...ALL]), { periods, minutes, changes: can[pick(can.length)] });
    { const all = Object.keys(GAMES[game].formations); s = setFormation(s, all[pick(all.length)]); }
    if (pick(2)) s = setNote(s, s.names[pick(s.names.length)], { from: s.minutes / (s.changes + 1), noDouble: !!pick(2) }); if (pick(2)) s = { ...s, keeperChanges: true, second: s.names[pick(s.names.length)] };
    const blocks = schedule(s).blocks; if (blocks.length > 1 && blocks[1].bench.length) s = swapInBlock(s, 1, { court: 1 }, { bench: 0 });
    const text = packTeam(s); assert(/^[\w-]+$/.test(text), 'not for an address'); assert(sorted(unpackTeam(text)) === sorted(s), `${sorted(unpackTeam(text))}\n${sorted(s)}`);
    assert(unpackTeam(text.slice(0, -5)) === null, 'cut');
  }
  for (const x of ['', 'abc', '%%', btoa('[]'), btoa('{}'), btoa('[2,"9v9"]'), btoa('null'), null]) same(unpackTeam(x), null, `broken ${x}`);
  const long = packTeam(setTime(team('11v11', 18), { periods: 2, minutes: 40, changes: 3 })).length; assert(long < 500, `${long} characters`); assert(markOf('ab') !== markOf('ba'), 'the mark');
});

// ── The words ────────────────────────────────────────────────────────────────
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36';
const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 };
test('every phone gets its own words', () => {
  const words = x => stepsFor(deviceOf(x)).map(s => s.slice(1).join(' ')).join(' / ');
  assert(/^Tap Share Not in sight\? Tap the menu button next to the address, or the three dots, then Share\..*Add to Home Screen.*Tap Add/.test(words({ userAgent: IPHONE })), 'iPhone'); assert(/top right of Safari/.test(words(IPAD)), 'iPad'); assert(/address bar of Chrome/.test(words({ userAgent: IPHONE.replace('Version/26.0', 'CriOS/141.0.0.0') })), 'Chrome on iPhone');
  assert(/menu of your browser.*Install app/.test(words({ userAgent: ANDROID })), 'Android'); assert(/^Open this page in Safari first/.test(words({ userAgent: `${IPHONE.replace(' Safari/604.1', '')} Instagram 400.0.0` })), 'inside Instagram'); assert(/^Open this page in Chrome first/.test(words({ userAgent: `${ANDROID} [FB_IAB/FB4A;FBAV/500.0.0]` })), 'inside Facebook on Android');
  same(deviceOf({ ...IPAD, maxTouchPoints: 0 }).apple, false, 'a Mac');
  // The first script of /install has its own short copy of the question.
  const start = read('match-day/app/install-start.mjs'); for (const ua of ['Instagram', 'FBAV', 'GSA/300', 'TikTok', '; wv)']) assert(new RegExp(/if \(\/(.*)\/i\.test\(n\.userAgent/.exec(start)[1], 'i').test(ua), ua);
});

// ── The pages ────────────────────────────────────────────────────────────────
const PHONE = [390, 844], TABLET = [820, 1180], COMPUTER = [1280, 900];
const answer = choice => (choice ? { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice, at: new Date().toISOString() }) } : {});
// there: the address of the app exists. home: opened from the home screen.
async function open(b, { size = PHONE, at = `${SITE}/match-day/`, there = true, choice = 'no', ua = IPHONE, home = false, storage = {}, init } = {}) {
  const touch = size !== COMPUTER, ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch, userAgent: ua, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript(s => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, { ...answer(choice), ...storage });
  await ctx.addInitScript(on => {
    const fake = (o, k, v) => Object.defineProperty(o, k, { value: v, configurable: true, writable: true });
    window.shared = []; fake(navigator, 'share', async x => { window.shared.push(x.url ?? 'file'); }); fake(navigator, 'canShare', () => true); if (on) fake(navigator, 'standalone', true);
    window.print = () => { dispatchEvent(new Event('beforeprint')); dispatchEvent(new Event('afterprint')); };
    // The question of Android.
    window.offerInstall = outcome => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.prompted = (window.prompted || 0) + 1; }; e.userChoice = Promise.resolve({ outcome }); dispatchEvent(e); return e.defaultPrevented; };
  }, home);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.errors = []; p.asked = []; p.setDefaultTimeout(8000); p.on('pageerror', e => p.errors.push(e.message)); p.on('request', r => p.asked.push(r.url() + (r.postData() || '')));
  p.there = there;
  await ctx.route(() => true, r => {
    const url = r.request().url(); if (!url.startsWith(SITE) && !(url.startsWith(APP) && p.there)) return r.abort();
    if (new URL(url).pathname === '/app') return r.fulfill({ contentType: 'text/html', body: '<title>board</title>' });
    const x = serve(url); if (x.to) return r.fulfill({ contentType: 'text/html', body: `<title>to ${x.to}</title>` });
    return x.file ? r.fulfill({ contentType: MIME[path.extname(x.file)] || 'text/plain', body: fs.readFileSync(x.file) }) : r.fulfill({ status: 404, body: '' });
  });
  await p.goto(at); return { ctx, p };
}
async function fill(p, names = ALL.slice(0, 12)) { if (!await p.isVisible('#names')) await p.click('.steps [data-go="match"]'); await p.fill('#names', names.join('\n')); if (await p.isVisible('#bar [data-go="line-up"]')) { await p.click('#bar [data-go="line-up"]'); await p.click('#bar [data-go="plan"]'); } await p.waitForSelector('#changes .row'); }
const ELSEWHERE = `${SITE}/app`;      // between two visits: from /install to /install#t= loads nothing
const seen = (p, id) => p.waitForSelector(id, { state: 'visible' }), stays = async (p, id) => { await p.waitForTimeout(1900); assert(!await p.isVisible(id), `${id} is there`); };
const kept = p => p.evaluate(() => JSON.parse(localStorage.getItem('courtdraw_match_day'))?.state ?? null), events = p => p.evaluate(() => [...(window.dataLayer || [])].map(a => [...a]).filter(a => a[0] === 'event').map(a => [a[1], a[2]]));
const over = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('before the address exists nobody sees an offer; on a computer, in an app and on a shared sheet nobody ever does', async b => {
  for (const [what, o] of [['no address yet', { there: false }], ['a computer', { size: COMPUTER, ua: undefined }], ['opened from the home screen', { home: true }]]) {
    const { ctx, p } = await open(b, o); await fill(p); await p.click('#print'); await stays(p, '#offer'); assert(!await p.isVisible('#install-entry') && !p.errors.length, `${what}: ${p.errors}`);
    if (o.size === COMPUTER) assert(!p.asked.some(u => u.startsWith(APP)), 'the app was asked for nothing'); await ctx.close();
  }
  const { ctx, p } = await open(b); await fill(p); await p.click('#share'); await p.click('#with-names'); await p.waitForFunction(() => window.shared.length); const url = await p.evaluate(() => window.shared[0]);
  await p.goto(url); await seen(p, '#shared-changes .row'); await stays(p, '#install-entry'); await ctx.close();
}, 'browser');

test('the card comes after print, picture and share, goes when the work goes on, and is gone for good once closed', async b => {
  for (const size of [PHONE, TABLET]) {
    const { ctx, p } = await open(b, { size }); await seen(p, '#install-entry a'); await fill(p); await stays(p, '#offer');
    for (const how of [() => p.click('#print'), () => p.click('#picture'), async () => { await p.click('#share'); await p.click('#no-names'); }]) { await how(); await seen(p, '#offer'); await p.click('#undo'); assert(!await p.isVisible('#offer'), 'it stays while somebody works'); await fill(p); }
    // Not while a question is open, and not after a share that was closed.
    await p.click('#print'); await p.click('#share'); await stays(p, '#offer'); await p.click('#no-share'); await p.evaluate(() => { navigator.share = async () => { throw new DOMException('', 'AbortError'); }; }); await p.click('#share'); await p.click('#no-names'); await stays(p, '#offer');
    await p.click('#print'); await seen(p, '#offer'); assert(await over(p) <= 0, 'too wide'); await p.click('#offer-no'); assert(!await p.isVisible('#offer'), 'closed'); await p.reload(); await seen(p, '#changes .row'); await p.click('#print'); await stays(p, '#offer');
    assert(await p.isVisible('#install-entry a') && !p.errors.length, `the small line stays: ${p.errors}`); await ctx.close();
  }
}, 'browser');

test('iPhone: the way to the help takes the line-up along, and Google Analytics never sees it', async b => {
  const { ctx, p } = await open(b, { choice: 'yes' }); await fill(p); await p.click('#print'); await seen(p, '#offer'); same(await p.textContent('#offer-go'), 'Show how', 'the button'); const mine = await kept(p);
  await p.evaluate(() => { addEventListener('pagehide', () => localStorage.setItem('test_events', JSON.stringify([...dataLayer].map(a => [...a]).filter(a => a[0] === 'event')))); });
  assert(!(await p.getAttribute('#install-entry a', 'href')).includes('#'), 'the line-up is in the link'); p.asked.length = 0; await p.click('#offer-go'); await p.waitForURL(`${APP}/install#t=*`); await seen(p, '#steps li');
  same(sorted(unpackTeam(p.url().split('#t=')[1])), sorted(mine), 'what comes along'); assert(!p.asked.some(u => /googletagmanager|google-analytics|privacy-choice|Leo/.test(u) || (u.includes('#t=') && !u.startsWith(`${APP}/install`))), p.asked.join('\n'));
  same([await p.locator('#steps li').count(), await p.locator('#steps svg').count(), await p.isVisible('#button'), await p.locator('link[rel="manifest"]').count(), await p.getAttribute('meta[name="apple-mobile-web-app-title"]', 'content')], [3, 3, false, 0, 'Match Day'], 'the help'); assert(/as a copy.*stays in the browser/.test(await p.textContent('#along')), 'the honest sentence');
  await p.reload(); assert(p.url().includes('#t='), 'the line-up has left the address'); await p.click('#back'); await seen(p, '#changes .row'); same(await kept(p), mine, 'the line-up in the browser');
  const sent = await p.evaluate(() => JSON.parse(localStorage.getItem('test_events'))); same(sent.filter(e => /install|pwa/.test(e[1])), [['event', 'pwa_ios_prompt_tapped', { event_category: 'install', app: 'match_day' }]], 'counted'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('the app on an iPhone offers to keep the line-up, once; what is there is only replaced with a yes, and Undo brings it back', async b => {
  const mine = team('9v9', 12), at = `${APP}/install#t=${packTeam(mine)}`, one = await open(b, { home: true, at }), { p } = one; await seen(p, '#carried');
  assert(/9v9, 12 players: Max, Leo, Ava…$/.test(await p.textContent('#carried-words')), await p.textContent('#carried-words')); assert(!await p.evaluate(() => location.hash) && await kept(p) === null, 'kept without asking'); await p.click('#carried-yes'); await seen(p, '#changes .row'); same(sorted(await kept(p)), sorted(mine), 'the line-up');
  await p.fill('#names', 'Quentin\nRosa').catch(async () => { await p.click('[data-go="match"]'); await p.fill('#names', 'Quentin\nRosa'); }); await p.goto(ELSEWHERE); await p.goto(at); await seen(p, 'main'); await p.waitForTimeout(200); assert(!await p.isVisible('#carried'), 'asked again'); same((await kept(p)).names, ['Quentin', 'Rosa'], 'what was made in the app');
  // Another line-up later: asked, with a warning.
  await p.goto(ELSEWHERE); await p.goto(`${APP}/install#t=${packTeam(team('7v7', 9))}`); await seen(p, '#carried'); assert(/takes the place/.test(await p.textContent('#carried-words')), 'no warning'); await p.click('#carried-yes'); same((await kept(p)).names.length, 9, 'replaced'); await p.click('#undo'); same((await kept(p)).names, ['Quentin', 'Rosa'], 'undo');
  assert(!p.errors.length, p.errors.join()); await one.ctx.close();
  for (const [hash, asks] of [[`#t=${packTeam(mine)}`, true], ['#t=broken', false], ['', false]]) { const x = await open(b, { home: true, at: `${APP}/install${hash}` }); await seen(x.p, '#names'); await x.p.waitForTimeout(100); same(await x.p.isVisible('#carried'), asks, `"${hash.slice(0, 9)}"`); if (asks) { await x.p.click('#carried-no'); same([await x.p.isVisible('#carried'), (await kept(x.p))?.names.length ?? 0], [false, 0], 'no, thanks'); } assert(!x.p.errors.length, x.p.errors.join()); await x.ctx.close(); }
}, 'browser');

test('the kept matches come along to the app, and never take the place of those that are there', async b => {
  const mine = team('9v9', 14), two = H.keepPast(H.nextPast(H.keepPast(H.noPast(), mine, '2027-01-02')), mine, '2027-01-09'), last = p => p.evaluate(() => JSON.parse(localStorage.getItem('courtdraw_match_day_last'))), at = `${APP}/install#t=${packTeam(mine)}.${H.packPast(two, 'football')}`;
  // From the browser: a kept match is the moment to offer the app, and it is in what comes along.
  const from = await open(b); await fill(from.p); await from.p.click('#keep-match'); await seen(from.p, '#offer'); const here = await last(from.p); await from.p.click('#offer-go'); await from.p.waitForURL(`${APP}/install#t=*`); const [line, matches] = from.p.url().split('#t=')[1].split('.'); same([unpackTeam(line).names.length > 0, H.unpackPast(matches)], [true, { matches: here.matches, open: here.open }], 'what comes along'); await from.ctx.close();
  const { ctx, p } = await open(b, { home: true, at }); await seen(p, '#carried'); same(await last(p), null, 'kept without asking'); await p.click('#carried-yes'); await seen(p, '#past'); same((await last(p)).matches, two.matches, 'the matches'); await p.click('#open-past'); same(await p.locator('#past-table tbody tr').count(), 14, 'the table');
  const other = H.keepPast(H.noPast(), team('7v7', 9), '2027-01-16'); await p.goto(ELSEWHERE); await p.goto(`${APP}/install#t=${packTeam(team('7v7', 9))}.${H.packPast(other, 'football')}`); await seen(p, '#carried'); await p.click('#carried-yes'); same((await last(p)).matches, two.matches, 'replaced'); assert(!p.errors.length, p.errors.join()); await ctx.close();
  const no = await open(b, { home: true, at }); await seen(no.p, '#carried'); await no.p.click('#carried-no'); same(await last(no.p), null, 'after a no'); await no.ctx.close(); const cut = await open(b, { home: true, at: at.slice(0, -30) }); await seen(cut.p, '#carried'); await cut.p.click('#carried-yes'); same([(await kept(cut.p)).names.length, await last(cut.p)], [14, null], 'a link that was cut'); assert(!cut.p.errors.length, cut.p.errors.join()); await cut.ctx.close();
}, 'browser');

// iOS takes the page that was added as the app, and shows the bar of the browser
// over every other one. So nothing here may leave /install.
test('opened from the home screen, /install is the app itself: no other page, not at the start and not later', async b => {
  for (const [size, choice] of [[PHONE, 'yes'], [TABLET, null], [PHONE, 'no']]) {
    const { ctx, p } = await open(b, { size, choice, home: true, at: ELSEWHERE }), pages = []; p.on('request', q => { if (q.isNavigationRequest()) pages.push(q.url()); });
    p.on('framenavigated', f => { if (f === p.mainFrame() && new URL(f.url()).pathname !== '/install') pages.push(`now at ${f.url()}`); });
    // What the cookie script, and Google after it, find in the address.
    await ctx.route(`${APP}/src/privacy-choice.js`, r => r.fulfill({ contentType: 'text/javascript', body: `window.found = location.href;\n${read('src/privacy-choice.js')}` }));
    const at = `${APP}/install#t=${packTeam(team('9v9', 12))}`, still = (n, what) => { same(pages.map(u => u.split('#')[0]), Array(n).fill(`${APP}/install`), what); same(new URL(p.url()).pathname, '/install', what); };
    await p.goto(at); await seen(p, '#carried'); await p.waitForFunction(() => window.found); same(await p.evaluate(() => [window.found, location.href, document.title, matchMedia('all').matches && document.querySelectorAll('h1').length]), [`${APP}/install`, `${APP}/install`, 'Match Day', 1], 'the start'); still(1, 'the start');
    if (choice === null) await p.click('#pc-no'); await p.click('#carried-yes'); await seen(p, '#changes .row'); await p.click('#print'); await stays(p, '#offer'); assert(!await p.isVisible('#install-entry') && !await p.locator('#steps').count(), 'the help is there too');
    await p.click('.steps [data-go="match"]'); await p.click('#again'); await p.click('#yes'); same(await p.inputValue('#names'), '', 'start again'); still(1, 'start again');
    await p.reload(); await seen(p, '#names'); assert(!await p.isVisible('#carried'), 'asked again'); still(2, 'a reload');
    // A refusal after "Accept" loads the page again: the same one.
    if (choice === 'yes') { await p.waitForFunction(() => window.cookieChoice); await p.click('footer [data-cookie-settings]'); await Promise.all([p.waitForEvent('load'), p.click('#pc-no')]); await seen(p, '#names'); still(3, 'a refusal'); }
    assert(!p.asked.some(u => decodeURIComponent(u).includes('Leo') || (u.includes('#t=') && !u.startsWith(`${APP}/install`))), 'the line-up in a request'); assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

test('Android: a real button, counted once and only after "Accept", and the app finds the line-up', async b => {
  for (const choice of ['yes', 'no']) {
    const { ctx, p } = await open(b, { ua: ANDROID, choice, at: `${APP}/install#t=${packTeam(team('5v5', 10))}` }); await seen(p, '#steps li'); same([p.url(), await p.locator('#steps li').count(), await p.locator('link[rel="manifest"]').count()], [`${APP}/install`, 2, 1], 'without the button: the menu; names are out of the address');
    await p.waitForFunction(() => window.cookieChoice); await p.click('footer [data-cookie-settings]'); assert(p.url() === `${APP}/install`, 'the cookie question is asked here'); await p.click(`#pc-${choice}`);
    await p.waitForFunction(() => window.cookieChoice); assert(await p.evaluate(() => window.offerInstall('accepted')), 'the bar of the browser'); await p.click('#button'); await seen(p, '#done'); await p.evaluate(() => dispatchEvent(new Event('appinstalled')));
    same([await p.evaluate(() => window.prompted), await events(p)], [1, choice === 'yes' ? [['app_install', { event_category: 'install', app: 'match_day', platform: 'android' }]] : []], 'counted'); assert(!(await p.evaluate(() => JSON.stringify([...dataLayer].map(a => [...a])))).includes('Leo'), 'names');
    await p.goto(`${APP}/`); await seen(p, '#carried'); await p.click('#carried-yes'); same((await kept(p)).names.length, 10, 'the line-up'); await p.reload(); await seen(p, '#changes .row'); assert(!await p.isVisible('#carried') && !await p.isVisible('#install-entry') && !p.errors.length, `installed: ${p.errors}`); await ctx.close();
  }
  // In the app, opened in the browser: the button is there at once. A no is a no.
  const { ctx, p } = await open(b, { ua: ANDROID, at: `${APP}/` }); await fill(p); await p.evaluate(() => window.offerInstall('dismissed')); await p.click('#print'); await seen(p, '#offer'); same(await p.textContent('#offer-go'), 'Install', 'the button'); await p.click('#offer-go'); await p.waitForFunction(() => window.prompted === 1); await p.click('#print'); await stays(p, '#offer'); same(await events(p), [], 'counted'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('cookies: an open question at the address of the app deletes nothing on courtdraw.app, a refusal does', async b => {
  const NAMES = ['_fbp', '_ga', '_ga_9NZSFKFV1N'], put = ctx => ctx.addCookies(NAMES.map(name => ({ name, value: 'x', domain: '.courtdraw.app', path: '/' })));
  const left = async ctx => (await ctx.cookies(SITE)).map(c => c.name).sort(), trackers = p => p.asked.filter(u => /googletagmanager|google-analytics|facebook/.test(u));
  for (const at of ['/', '/install']) {
    const { ctx, p } = await open(b, { choice: null, ua: ANDROID, at: 'about:blank' }); await put(ctx); await p.goto(APP + at); await seen(p, '#pc-bar'); same(await left(ctx), NAMES, `${at}, open question`);
    await p.goto(APP + (at === '/' ? '/install' : '/')); await seen(p, '#pc-bar'); await p.goto('about:blank'); same([await left(ctx), trackers(p)], [NAMES, []], `${at}, after leaving`);
    await p.goto(APP + at); await p.click('#pc-no'); same(await left(ctx), [], `${at}, refused`); await put(ctx); await p.reload(); await p.waitForFunction(() => window.cookieChoice?.() === 'no'); same([await left(ctx), trackers(p)], [[], []], `${at}, refused before`); assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
  const { ctx, p } = await open(b, { choice: null, at: 'about:blank' }); await put(ctx); await p.goto(`${SITE}/match-day/`); await seen(p, '#pc-bar'); same(await left(ctx), [], 'courtdraw.app, as before'); await ctx.close();
}, 'browser');

test('in the browser of another app: the way out first, and the line-up stays in the address', async b => {
  for (const ua of [`${IPHONE} Instagram 400.0.0`, `${ANDROID} Instagram 400.0.0`]) { const { ctx, p } = await open(b, { ua, at: `${APP}/install#t=${packTeam(team('9v9', 11))}` }); assert(/^Open this page in (Safari|Chrome) first/.test((await p.textContent('#steps')).trim()) && p.url().includes('#t='), await p.textContent('#steps')); await ctx.close(); }
  const { ctx, p } = await open(b, { size: COMPUTER, ua: undefined, at: `${APP}/install` }); assert(await p.isVisible('#elsewhere') && !await p.isVisible('#steps') && !await p.isVisible('#along'), 'a computer'); await ctx.close();
}, 'browser');

test('from the app: links and shared sheets lead to courtdraw.app, and the board gets positions and no names', async b => {
  const { ctx, p } = await open(b, { at: `${APP}/`, home: true, choice: 'yes' }); await fill(p); await p.click('#share'); await p.click('#with-names'); await p.waitForFunction(() => window.shared.length); assert((await p.evaluate(() => window.shared[0])).startsWith(`${SITE}/match-day/#m=`), 'the link');
  p.asked.length = 0; await p.click('#to-board'); await p.waitForFunction(() => document.title === 'board' && location.search === '?loadplay=1'); const play = await p.evaluate(() => JSON.parse(sessionStorage.getItem('courtdraw_queued_play')));
  same([play.name, play.courtId, play.tokens.length], ['9v9, 3-2-3', 'football_full', 9], 'the play'); assert(!/Leo|Max/.test(JSON.stringify(play) + decodeURIComponent(p.asked.join())), 'a name'); assert(!p.errors.length, p.errors.join()); await ctx.close();
  for (const [hash, to] of [['5v5,x', null], ['toString,x', null], ['9v9,constructor', null], ['5v5', null], [`5v5,${Object.keys(GAMES['5v5'].formations)[0]}`, 'basketball_half']]) { const x = await open(b, { at: `${SITE}/match-day/#board=${hash}` }); if (to) await x.p.waitForFunction(() => document.title === 'board' && location.search === '?loadplay=1'); else await seen(x.p, '#names'); same(await x.p.evaluate(() => JSON.parse(sessionStorage.getItem('courtdraw_queued_play'))?.courtId ?? null), to, hash); assert(!x.p.errors.length, x.p.errors.join()); await x.ctx.close(); }
}, 'browser');

test('phone, tablet and computer, 320 px and large text: nothing too wide, and everything large enough for a finger', async b => {
  const small = p => p.$$eval('#offer button, #install-entry a, #carried button, #button, #back, .install footer a', all => all.filter(e => e.offsetParent).map(e => [e.id || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 43.5).map(([n, r]) => `${n} ${r.width}x${r.height}`));
  for (const [size, big] of [[[320, 568]], [[320, 568], true], [PHONE], [TABLET], [[1180, 820]], [COMPUTER]]) {
    const touch = size !== COMPUTER, what = `${size}${big ? ' large text' : ''}`, large = async p => { if (big) await p.addStyleTag({ content: 'html{font-size:200%}' }); };
    const one = await open(b, { size, at: `${APP}/#t=${packTeam(team('11v11', 18, ALL.map((n, i) => (i ? n : 'Maximilian-Alexander'))))}` }); await seen(one.p, '#carried'); await large(one.p); assert(await over(one.p) <= 0, `${what}: the question is too wide`); same(await small(one.p), [], what); await one.p.click('#carried-yes');
    if (touch) { await one.p.click('#print'); await seen(one.p, '#offer'); assert(await over(one.p) <= 0, `${what}: the card is too wide`); same(await small(one.p), [], what); const [a, z] = await one.p.evaluate(() => ['#offer', '#ways'].map(q => document.querySelector(q).getBoundingClientRect().toJSON())); assert(a.bottom <= z.top + 1 || a.right <= z.left || z.right <= a.left, `${what}: the card lies on the buttons`); }
    await one.ctx.close();
    for (const ua of [IPHONE, ANDROID]) { const { ctx, p } = await open(b, { size, ua, at: `${APP}/install#t=${packTeam(team('9v9', 11))}` }); await seen(p, 'h1'); await large(p); assert(await over(p) <= 0, `${what}: the help is too wide`);
      const rows = await p.$$eval('.install main > *, .install footer', all => all.filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).map(r => [r.top, r.bottom, (r.left + r.right) / 2])); assert(rows.length > 4 && rows.every(([top, , middle], i) => !i || (top >= rows[i - 1][1] - 1 && Math.abs(middle - rows[0][2]) < 2)), `${what}: the help is not one column`);
      same(await small(p), [], what); if (ua === ANDROID && touch) { await p.evaluate(() => window.offerInstall('accepted')); await seen(p, '#button'); same(await small(p), [], what); } assert(!p.errors.length, p.errors.join()); await ctx.close(); }
  }
}, 'browser');

// For a condition with await in it: waitForFunction takes the promise for a yes.
async function until(p, condition) { for (const end = Date.now() + 15000; !await p.evaluate(condition);) { assert(Date.now() < end, `never came: ${condition}`); await p.waitForTimeout(50); } }

// ── Without a connection ─────────────────────────────────────────────────────
// The app at an address of its own, as the phone sees it.
let mode = '';
const srv = http.createServer((q, r) => {
  if (mode === 'down') return q.socket.destroy(); if (mode === 'slow') return;
  if (mode === 'broken') { r.writeHead(503); return r.end('unavailable'); }
  if (mode === 'older' && q.url === '/install') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>older</title><script>navigator.serviceWorker.register("/sw.js")</script>'); }
  if (mode === 'older' && q.url === '/sw.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(read('match-day/app/sw.js').replace(/match-day-v\d+/, 'match-day-v1')); }
  const x = serve((mode === 'before' ? SITE : APP) + q.url); if (!x.file) { r.writeHead(x.to ? 302 : 404, x.to ? { location: x.to } : {}); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(x.file)] || 'text/plain' }); fs.createReadStream(x.file).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const LOCAL = `http://127.0.0.1:${srv.address().port}`;
test('after one visit the app opens without a connection, on a weak one and when the server is broken, also from the icon of an iPhone', async b => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' }), p = await ctx.newPage(); p.setDefaultTimeout(15000); mode = '';
  await ctx.route(u => u.origin !== LOCAL, r => r.abort());
  await p.goto(`${LOCAL}/`); await p.evaluate(() => navigator.serviceWorker.ready); await until(p, async () => navigator.serviceWorker.controller && (await (await caches.open((await caches.keys())[0])).keys()).length === 11);
  for (mode of ['down', 'broken', 'slow']) { const before = Date.now(); await p.goto(`${LOCAL}/?from=${mode}`); await p.waitForSelector('#names'); assert(Date.now() - before < 9000, `${mode}: ${Date.now() - before} ms`); if (mode !== 'slow') { await p.goto(`${LOCAL}/install`); await p.waitForSelector('h1'); } }
  const line = packTeam(team('9v9', 12)); await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); for (mode of ['down', 'broken', 'slow']) { await p.goto('about:blank'); await p.goto(`${LOCAL}/install#t=${line}`); await p.waitForSelector('#carried', { state: 'visible' }); same(await p.evaluate(() => location.pathname + location.hash), '/install', `the icon, ${mode}`); }
  same(await p.evaluate(async () => (await caches.keys()).length), 1, 'one store'); mode = ''; await ctx.close();
}, 'browser');

test('who opened the address while it still showed the homepage of CourtDraw gets the app, with its own name, at once', async b => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' }), p = await ctx.newPage(); p.setDefaultTimeout(15000); mode = 'before';
  await ctx.route(u => u.origin !== LOCAL, r => r.abort());
  await p.goto(`${LOCAL}/`); await until(p, async () => navigator.serviceWorker.controller && await caches.match('/manifest.json')); assert((await p.evaluate(() => caches.keys()))[0].startsWith('courtdraw-'), 'not the worker of CourtDraw'); mode = '';
  await p.goto(`${LOCAL}/`); await p.waitForSelector('#names'); same(await p.evaluate(async () => (await (await fetch(document.querySelector('link[rel="manifest"]').href)).json()).name), 'Match Day', 'the name');
  await until(p, async () => (await caches.keys()).join() === 'match-day-v3'); mode = 'down'; await p.goto(`${LOCAL}/`); await p.waitForSelector('#names'); mode = ''; await ctx.close();
}, 'browser');

test('an icon that is on the home screen already is repaired by the update alone', async b => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' }), p = await ctx.newPage(); p.setDefaultTimeout(15000); mode = 'older';
  await ctx.route(u => u.origin !== LOCAL, r => r.abort()); await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  const icon = `${LOCAL}/install#t=${packTeam(team('9v9', 12))}`; await p.goto(icon); await until(p, async () => navigator.serviceWorker.controller && !!await caches.match('/install')); same(await p.title(), 'older', 'the older version'); mode = '';
  await p.goto('about:blank'); await p.goto(icon); await p.waitForSelector('#carried', { state: 'visible' }); same(await p.evaluate(() => location.pathname), '/install', 'the first start after it');
  await until(p, async () => (await caches.keys()).join() === 'match-day-v3'); mode = 'down'; await p.goto('about:blank'); await p.goto(icon); await p.waitForSelector('#carried', { state: 'visible' }); mode = ''; await ctx.close();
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
srv.closeAllConnections?.(); srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
