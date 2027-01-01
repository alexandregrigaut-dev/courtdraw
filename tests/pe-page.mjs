// The page for PE teachers, /pe-teachers/, which our ads lead to. What it
// promises is compared with the app, and its links are opened.
//
// Run: node tests/pe-page.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const PLAYS = require(path.join(ROOT, 'tactics-library.js')), { COURTS, SPORTS } = require(path.join(ROOT, 'scripts/court-count.js'));
const page = () => read('pe-teachers/index.html'), main = () => page().match(/<main>[\s\S]*<\/main>/)[0], app = () => read('courtdraw-app.html');
const text = s => s.replace(/<(style|svg|script)\b[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const heads = tag => [...main().matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map(m => text(m[1]));
const SIX = ['basketball_half', 'volleyball', 'football_full', 'netball', 'rugby_union', 'badminton_singles'], US = ['basketball_half', 'football_full', 'volleyball', 'pickleball', 'american_football', 'badminton_singles'];
const { LIVE } = await import(pathToFileURL(path.join(ROOT, 'scripts/lesson-pages.mjs')));

test('title, description and headings, the same for Google and for a shared link', () => {
  const s = page(), all = re => [...s.match(/<head>[\s\S]*?<\/head>/)[0].matchAll(re)].map(m => text(m[1]));
  const titles = all(/(?:<title>|(?:og|twitter):title" content=")([^"<]*)/g), about = all(/(?:name="|og:|twitter:)description" content="([^"]*)"/g);
  assert(titles.length === 3 && titles.every(t => t === 'Tactics Board for PE Teachers | CourtDraw'), titles.join(' / '));
  assert(about.length === 3 && new Set(about).size === 1 && about[0].length <= 160 && about[0].includes(`${COURTS} courts and pitches for ${SPORTS} sports`), about.join(' / '));
  assert(s.includes('<link rel="canonical" href="https://courtdraw.app/pe-teachers/" />') && s.includes('og:url" content="https://courtdraw.app/pe-teachers/"'), 'the address');
  assert(heads('h1').join() === 'The Sports You Teach in PE, on One Board', heads('h1').join());
  const want = ['Show It Before They Run It', 'Ready-Made Plays for Your Next Class', 'Teaching a Sport You Never Played?', 'Free for One Court. Pro for All of Them', 'Questions'];
  const at = want.map(h => heads('h2').indexOf(h)); assert(at.every((a, i) => a > (at[i - 1] ?? -1)), heads('h2').join(' / '));
});

test('nothing of the basketball page is left behind', () => {
  const s = page().replace(/<footer>[\s\S]*<\/footer>/, '').replace(/<main>[\s\S]*<\/main>/, ''); assert(!/basketball/i.test(s), (s.match(/.{60}basketball.{40}/i) || [])[0]);
  const data = JSON.parse(page().match(/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'], seen = [...main().matchAll(/<div class="faq-item">\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => [text(m[1]), text(m[2])]);
  assert(seen.length === 5 && JSON.stringify(data.find(g => g['@type'] === 'FAQPage').mainEntity.map(q => [q.name, q.acceptedAnswer.text])) === JSON.stringify(seen), 'the questions for Google are others than on the page');
  assert(JSON.stringify(data.find(g => g['@type'] === 'BreadcrumbList').itemListElement.map(i => i.item)) === '["https://courtdraw.app/","https://courtdraw.app/pe-teachers/"]', 'the path');
});

test('it promises only what the app does', () => {
  const s = text(main());
  // There is no cricket, baseball or athletics in the app.
  assert(!/every sport you teach|every sport|all sports|in a minute|60 seconds|free forever/i.test(s + page().match(/<head>[\s\S]*?<\/head>/)[0]), 'a promise that is too large');
  assert(/press Full screen/.test(s) && !/part of the Club plan/.test(s), 'the full screen is for everybody');
  const free = +app().match(/FREE_SAVES\s*=\s*(\d+)/)[1]; assert(free === 3 && /[Tt]hree plays are free/.test(s), 'the number of free plays');
  assert(/opened it once on that device/.test(s), 'without internet: only after a first time'); assert(/play with one step/.test(s), 'which plays can be shared free');
  assert(!/\b(teachers?|schools?) (say|love|trust)|[“”]|\d+ (teachers|schools)/i.test(s), 'a quote or a number');
  assert(!/\b(practice|training|squad|center|centre|defen[cs]e)\b/i.test(s.replace(/<[^>]+>/g, '').replace(/Ready-Made Plays[\s\S]*?Teaching a Sport/, '')), 'a word that is only right in one country, or for a club');
});

test('six plays from at least five sports, each with its sport', () => {
  const six = [...main().matchAll(/<div class="play-card">([\s\S]*?)<\/p>/g)].map(m => { const p = PLAYS.find(p => p.id === m[1].match(/\/app\?play=(\w+)/)[1]); assert(text(m[1]).includes(p.name) && text(m[1]).includes(p.sport), text(m[1])); return p; });
  assert(six.length === 6 && new Set(six.map(p => p.sport)).size >= 5, six.map(p => p.sport).join()); assert(six.every(p => !(p.phases || []).length), 'a play with several steps');
});

test('the price block is the one of the homepage, apart from the list under Pro', () => {
  // The list under Pro is shorter here: the page stays as it is while the ads run.
  const block = s => s.match(/<div class="switch"[\s\S]*?Cancel anytime\.<\/p>/)[0].replace(/href="\/?login/g, 'href="/login').replace(' id="pro-plan"', '').replace('/app?courts=pe"', '/app?courts=1"').replace(/<li>All \d+ courts<\/li>[\s\S]*?<\/ul>/, '');
  assert(block(page()) === block(read('index.html')), 'they differ: run node scripts/sync-plays.mjs'); assert(!/["']login\.html/.test(page()), 'an address that is wrong in this folder');
  assert(page().match(/const PRICING = \{[\s\S]*?\};/)[0] === read('index.html').match(/const PRICING = \{[\s\S]*?\};/)[0], 'the amounts');
});

test('Pro: the sessions stand near the top of the list, in the words of a teacher', () => {
  const pro = [...main().matchAll(/<li>([^<]*)<\/li>/g)].map(m => m[1]), at = pro.findIndex(l => /^All \d+ courts$/.test(l)); assert(at >= 0 && pro[at + 2] === 'Sessions: plan your lesson, start it on court, send it by link', pro.join(' | '));
});

test('the page is linked: sitemap, homepage, guide, and its address without a slash', () => {
  assert(read('sitemap.xml').includes('<loc>https://courtdraw.app/pe-teachers/</loc>'), 'sitemap'); assert(/<footer>[\s\S]*href="\/pe-teachers\/"/.test(read('index.html')), 'homepage');
  assert(read('guides/coaching-a-sport-you-have-never-played/index.html').includes('href="/pe-teachers/"'), 'guide'); assert(main().includes('href="/guides/coaching-a-sport-you-have-never-played/"'), 'the link to the guide');
  assert(/from = "\/pe-teachers"\s+to\s+= "\/pe-teachers\/"/.test(read('netlify.toml')), 'netlify.toml');
});

const NO = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }) };
async function open(b, [width, height], { storage = NO, zone = 'Europe/Budapest', more = {}, before } = {}) {
  const phone = width < 600, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block', timezoneId: zone, ...more }), asked = [];
  await ctx.addInitScript(s => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, storage);
  await ctx.route(u => u.origin !== BASE, r => { asked.push(new URL(r.request().url()).hostname); return r.abort(); });
  if (before) await ctx.addInitScript(before);
  const p = await ctx.newPage(); p.errors = []; p.asked = asked; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(10000);
  await p.goto(`${BASE}/pe-teachers/`); await p.waitForTimeout(300); return { ctx, p };
}

test('from a small phone to a computer: button and board on the first screen, nothing cut or too wide', async b => {
  for (const [size, storage] of [[[360, 740], NO], [[390, 844], NO], [[390, 844], {}], [[768, 1024], NO], [[820, 1180], NO], [[1280, 760], NO]]) {
    const { ctx, p } = await open(b, size, { storage });
    const got = await p.evaluate(() => {
      const box = e => e.getBoundingClientRect(), shown = [...document.querySelectorAll('.device > svg')].filter(s => box(s).width), hero = box(shown[0]), btn = box(document.querySelector('.sp-hero .btn-primary')), cut = [];
      for (const s of shown) { const r = box(s); for (const t of s.querySelectorAll('text')) { const q = box(t); if (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1) cut.push(t.textContent); } }
      return { shown: shown.length, half: hero.top + hero.height / 2, btn: btn.bottom, tall: btn.height, over: document.documentElement.scrollWidth - innerWidth, cut, small: [...document.querySelectorAll('.sport')].filter(e => box(e).height < 44).length, asked: !!document.getElementById('pc-bar') };
    });
    assert(got.shown === 3 && !got.cut.length, `${size}: ${got.shown} pictures, cut off: ${got.cut}`); assert(got.over <= 0, `${size}: ${got.over} px too wide`);
    assert(got.btn < size[1] && got.tall >= 44 && (got.asked || got.half <= size[1]), `${size}: ${JSON.stringify(got)}`); assert(got.asked === (storage !== NO), 'the cookie question'); assert(!got.small && !p.errors.length, `${size}: ${got.small} ${p.errors}`);
    await ctx.close();
  }
}, 'browser');

test('every button opens what it says', async b => {
  const { ctx, p } = await open(b, [390, 844]);
  const to = await p.evaluate(() => ({ board: [...document.querySelectorAll('nav .btn-primary, .sp-hero a[href^="/app"], .sp-cta .btn-primary')].map(a => a.getAttribute('href')), courts: [...document.querySelectorAll('.pe-courts .sport')].map(a => a.getAttribute('href')) }));
  assert(to.board.length === 3 && to.board.every(h => h === '/app?courts=pe'), to.board.join()); assert(to.courts.join() === SIX.map(c => `/app?court=${c}`).join(), to.courts.join());
  await p.click('.sp-hero a[href^="/app"]'); await p.waitForFunction(() => document.querySelector('#modal-court-picker.open'));
  for (const court of SIX) {
    await p.goto(`${BASE}/pe-teachers/`); await p.click(`.sport[href$="=${court}"]`); await p.waitForFunction(c => typeof state !== 'undefined' && state.courtId === c && document.querySelector('.player-token'), court);
    await p.waitForTimeout(700); assert(!await p.locator('.modal-backdrop.open').count(), `${court}: a window lies over the court`);
  }
  await ctx.close();
}, 'browser');

test('the prices follow the time zone, without asking another site, and each plan has its checkout', async b => {
  for (const [zone, want] of [['Europe/London', 'about £5 a month or about £45 a year'], ['America/New_York', 'about $7 a month or about $59 a year'], ['America/Indiana/Knox', 'about $7 '], ['America/Toronto', 'about C$9 '], ['Australia/Perth', 'about A$10 '], ['Europe/Budapest', 'then €6 a month or €49 a year'], ['America/Mexico_City', 'then €6 a month']]) {
    const { ctx, p } = await open(b, [1280, 760], { zone }), words = await p.textContent('#price-lines');
    assert(words.includes(want), `${zone}: ${words}`); assert(!p.asked.filter(h => !/^fonts\./.test(h)).length, `asked: ${p.asked}`);
    if (zone === 'Europe/London') { await p.click('#toggle-annual'); const to = await p.evaluate(() => [...document.querySelectorAll('.plans a.btn')].map(a => new URL(a.href).pathname + new URL(a.href).search).join(' ')); assert(to === '/app?courts=pe /login.html?checkout=proYearly /login.html?checkout=club', to); }
    assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

if (LIVE) test('the free lessons: first button, directly under the picture, each with its sport and its page', async b => {
  const s = text(main()), at = w => main().indexOf(w), order = ['hero-moves', 'id="lessons"', 'pe-courts">'].map(at); assert(order.every((a, i) => a > (order[i - 1] ?? 0)), order.join());
  assert(s.includes('45 minutes, age 8 to 12 (UK Years 4 to 7, US Grades 3 to 6)'), 'the age'); assert(/See All 20 Lessons The other 15 come with Pro\./.test(s), 'what the others are'); assert((s.match(/Five lessons and one court are free\. No account, no card\./g) || []).length === 2, 'what is free');
  for (const size of [[360, 640], [390, 660], [1366, 768]]) {
    const { ctx, p } = await open(b, size), names = (await p.locator('.pe-lessons .sport').allTextContents()).map(t => t.replace(/\s+/g, ' ').trim());
    assert(names.join(' | ') === 'Basketball: Pass and Move | Football (soccer): Stop, Look, Pass | Volleyball: Catch, Throw, Move | Tennis: Racket and Ball | Pickleball: Paddle and Kitchen', names.join(' | '));
    await p.click('.sp-hero .btn-primary'); await p.waitForFunction(() => { const a = document.querySelector('.pe-lessons .sport').getBoundingClientRect(); return a.top > 60 && a.bottom <= innerHeight; }, null, { timeout: 4000 });
    for (const [href, name] of await p.$$eval('.pe-lessons .sport', all => all.map(a => [a.getAttribute('href'), a.textContent.split(':')[1].trim()]))) { await p.goto(BASE + href); assert((await p.textContent('h1')).includes(name), href); }
    await ctx.close();
  }
}, 'browser');

test('what is free stands on the first screen of a small phone, also under the cookie question and without JavaScript', async b => {
  for (const size of [[360, 640], [390, 660]]) for (const more of [{}, { javaScriptEnabled: false }]) {
    const { ctx, p } = await open(b, size, { storage: {}, more }), box = q => p.locator(q).first().boundingBox(), free = await box('.sp-hero .under'), last = await box('.sp-hero a[href^="/app"]');
    assert(free.y + free.height <= size[1] && free.y > last.y && free.y - last.y - last.height < 20, `${size}: ${JSON.stringify(free)}`); assert(await p.locator('.pe-send').isVisible() === !('javaScriptEnabled' in more), 'the link for the computer'); await ctx.close();
  }
}, 'browser');

test('with large text nothing leaves the screen, and the first button begins on it', async b => {
  for (const size of [[360, 640], [390, 660], [430, 860]]) {
    const { ctx, p } = await open(b, size, { storage: {} }); await p.addStyleTag({ content: 'html { font-size: 150%; }' }); await p.waitForTimeout(200);
    const out = await p.evaluate(wide => [...document.querySelectorAll('nav .btn, nav .nav-logo, main h1, main h2, main p, main .btn, main .sport, .pe-send')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > wide + 1 || r.left < -1); }).map(e => e.textContent.trim().slice(0, 30)), size[0]);
    assert(!out.length, `${size}: ${out.join(' | ')}`); const first = await p.locator('.sp-hero .btn-primary').boundingBox(); assert(first.y < size[1], `${size}: ${JSON.stringify(first)}`); await ctx.close();
  }
}, 'browser');

test('the line under the headline names the lessons when they are open, and the link under the picture stands in its middle', async b => {
  const LINES = { true: 'Open a ready-made lesson or draw your own play. Show it to the class on your tablet or the big screen.', false: 'Pick the court, move the players, draw the arrows and show the class on your tablet or the big screen.' };
  assert(main().includes(`<p class="line">${LINES[LIVE]}</p>`) && !main().includes(LINES[!LIVE]), 'the line');
  for (const size of [[320, 568], [390, 844], [820, 1180], [1366, 768]]) {
    const { ctx, p } = await open(b, size), got = () => p.evaluate(() => { const r = e => e.getBoundingClientRect(), a = r(document.querySelector('.under-play a')), box = r(document.querySelector('.device')), g = r(document.getElementById('hero-again')); return { off: Math.abs((a.left + a.right) / 2 - (box.left + box.right) / 2), left: a.left, over: g.left < a.right && g.right > a.left && g.top < a.bottom - 1 && g.bottom > a.top + 1, out: g.right > innerWidth, lines: g.height > 50 }; });
    const one = await got(); await p.evaluate(() => document.getElementById('hero-again').classList.add('on')); const two = await got();
    assert(one.off < 2 && two.left === one.left && !two.over && !two.out && !two.lines, `${size}: ${JSON.stringify([one, two])}`); await ctx.close();
  }
}, 'browser');

test('who comes from a lesson for the price sees the Pro plan first, with Monthly and Yearly above it', async b => {
  for (const [width, height] of [[360, 640], [390, 844], [820, 1180], [1366, 768]]) {
    const { ctx, p } = await open(b, [width, height]); await p.goto('about:blank'); await p.goto(`${BASE}/pe-teachers/#pro-plan`); await p.waitForTimeout(500);
    const g = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return { nav: r('nav').bottom, choice: r('.switch').top, plan: r('#pro-plan').top, go: r('#btn-pro-plan').bottom, first: [...document.querySelectorAll('.plan')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || (b.id === 'pro-plan') - (a.id === 'pro-plan'))[0].id, h: innerHeight }; });
    assert(g.first === 'pro-plan' && g.choice >= g.nav && g.plan > g.choice && g.go < g.h - 60, `${width}: ${JSON.stringify(g)}`); await ctx.close();
  }
}, 'browser');

test('the letters of the first picture: A and B play, X defends, and the steps say the same', () => {
  const hero = main().match(/<div class="picture">[\s\S]*?<\/section>/)[0]; for (const svg of hero.match(/<svg class="(?:upright|wide)"[\s\S]*?<\/g><\/svg>/g)) { const names = [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map(m => m[1]).sort().join(); assert(names === 'A,B,X,X', names); }
  assert(!/\b(PG|SF)\b/.test(text(hero)) && /A passes to B, a teammate at the side\./.test(text(hero)), text(hero)); assert(/>PG</.test(read('basketball-tactics-board/index.html')), 'the basketball page keeps its letters');
});

test('the courts of American schools for the time zones of the United States, for everybody else the six of the page', async b => {
  for (const [zone, want] of [['America/Chicago', US], ['America/Indiana/Knox', US], ['Europe/London', SIX], ['America/Toronto', SIX], ['Europe/Budapest', SIX]]) {
    const { ctx, p } = await open(b, [390, 844], { zone }), got = await p.$$eval('.pe-courts .sport', all => all.map(a => [a.getAttribute('href').split('=')[1], a.querySelector('img').getAttribute('src').match(/(\w+)\.svg/)[1], a.textContent.trim()]));
    assert(got.map(g => g[0]).join() === want.join() && got.every(g => g[0] === g[1]), `${zone}: ${got.join(' | ')}`); assert(got[want.indexOf('football_full')][2] === (want === US ? 'Soccer' : 'Football / Soccer'), zone); await ctx.close();
  }
  for (const id of [...SIX, ...US]) assert(fs.existsSync(path.join(ROOT, `assets/courts/${id}.svg`)) && app().includes(`id:'${id}'`), id);
}, 'browser');

test('the page for the school computer: the share window, else the link is copied, else its address is said', async b => {
  const send = async (before, said) => {
    const { ctx, p } = await open(b, [390, 844], { before }); await p.click('.pe-send'); await p.waitForFunction(t => document.querySelector('.pe-send').textContent.includes(t), said); const got = await p.evaluate(() => window.got); assert(!p.errors.length && !p.asked.some(h => !/^fonts\./.test(h)), `${p.errors} ${p.asked}`); await ctx.close(); return got; };
  const share = how => `window.got = []; Object.defineProperty(navigator, 'share', { value: d => { got.push(d.url); return ${how}; } });`, clip = how => `Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { got.push('copy ' + t); return ${how}; } } });`, AT = 'https://courtdraw.app/pe-teachers/';
  const no = name => `Promise.reject(new DOMException('no', '${name}'))`, quiet = 'Send this page to my school computer';
  assert((await send(share('Promise.resolve()') + clip('Promise.resolve()'), quiet)).join() === AT, 'the share window');
  assert((await send(share(no('AbortError')) + clip('Promise.resolve()'), quiet)).join() === AT, 'closed by the teacher: nothing more');
  assert((await send(share(no('NotAllowedError')) + clip('Promise.resolve()'), 'Link copied')).join() === `${AT},copy ${AT}`, 'refused: copied');
  await send(`window.got = []; Object.defineProperty(navigator, 'share', { value: undefined });${clip('Promise.resolve()')}`, 'Link copied');
  await send(`window.got = []; Object.defineProperty(navigator, 'share', { value: undefined }); Object.defineProperty(navigator, 'clipboard', { value: undefined }); Document.prototype.execCommand = () => false;`, 'open courtdraw.app/pe-teachers');
  for (const size of [[820, 1180], [1366, 768]]) { const { ctx, p } = await open(b, size); assert(!await p.locator('.pe-send').isVisible(), `${size}: only on a phone`); await ctx.close(); }
}, 'browser');

test('from this page the app asks "What do you teach?", with the sports of a school first; for everybody else nothing changes', async b => {
  const list = async (query, free) => { const { ctx, p } = await open(b, [390, 844]); if (free) await p.evaluate(() => localStorage.setItem('cd_free_sport', 'netball')); await p.goto(`${BASE}/app?courts=${query}`); await p.waitForSelector('#modal-court-picker.open .court-card');
    const got = await p.evaluate(() => ({ asks: document.querySelector('#court-grid-container strong')?.textContent, heads: [...document.querySelectorAll('.cat-label')].map(e => e.textContent), names: [...document.querySelectorAll('.court-card-name')].map(e => e.textContent) }));
    await p.fill('#court-search', 'netball'); got.found = await p.locator('.court-card-name').allTextContents(); await ctx.close(); return got; };
  const pe = await list('pe'), others = await list('1'), sports = [...new Set(pe.names.map(n => n.replace(/ \(.*/, '')))];
  assert(pe.asks === 'What do you teach?' && pe.heads[0] === 'At School' && sports.slice(0, 6).join() === 'Basketball,Football / Soccer,Volleyball,Netball,Badminton,Tennis', JSON.stringify(pe)); assert(pe.found.join() === 'Netball', pe.found.join());
  assert(others.asks === 'What sport do you coach?' && others.heads[0] === 'Field Sports' && !others.heads.includes('At School'), JSON.stringify(others)); assert([...pe.names].sort().join() === [...others.names].sort().join(), 'a court is missing, or there twice');
}, 'browser');

const only = process.argv[2];
let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only));
const say = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n')[0]}`); };
for (const t of run.filter(t => !t.only)) try { await t.fn(); say(1, t.name); } catch (e) { say(0, t.name, e); }
for (const engine of run.some(t => t.only) ? (process.env.ENGINES || 'chromium,webkit').split(',') : []) {
  let b;
  try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) { say(0, engine, e); } else console.log(`  – ${engine} is not here`); continue; }
  for (const t of run.filter(t => t.only)) try { await t.fn(b); say(1, `${engine}: ${t.name}`); } catch (e) { say(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
