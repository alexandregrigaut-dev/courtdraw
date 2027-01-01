// The page for PE teachers, /pe-teachers/, which our ads lead to. What it
// promises is compared with the app, and its links are opened.
//
// Run: node tests/pe-page.mjs [part of a test name]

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
const SIX = ['basketball_half', 'volleyball', 'football_full', 'netball', 'handball', 'badminton_singles'];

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
  assert(!/\b(practice|training|squad|center|centre|defen[cs]e)\b/i.test(s.replace(/<[^>]+>/g, '').replace(/Ready-Made Plays[\s\S]*?Teaching a Sport/, '').replace(/1 training: plan your lesson|Unlimited trainings/g, '')), 'a word that is only right in one country, or for a club');
});

test('six plays from at least five sports, each with its sport', () => {
  const six = [...main().matchAll(/<div class="play-card">([\s\S]*?)<\/p>/g)].map(m => { const p = PLAYS.find(p => p.id === m[1].match(/\/app\?play=(\w+)/)[1]); assert(text(m[1]).includes(p.name) && text(m[1]).includes(p.sport), text(m[1])); return p; });
  assert(six.length === 6 && new Set(six.map(p => p.sport)).size >= 5, six.map(p => p.sport).join()); assert(six.every(p => !(p.phases || []).length), 'a play with several steps');
});

test('the price block is the one of the homepage, apart from the list under Pro and the words for a training', () => {
  // The list under Pro is shorter here: the page stays as it is while the ads run.
  const block = s => s.match(/<div class="switch"[\s\S]*?Cancel anytime\.<\/p>/)[0].replace(/href="\/?login/g, 'href="/login').replace(/<li>All \d+ courts<\/li>[\s\S]*?<\/ul>/, '').replace(/<li>1 training[^<]*<\/li>/, '');
  assert(block(page()) === block(read('index.html')), 'they differ: run node scripts/sync-plays.mjs'); assert(!/["']login\.html/.test(page()), 'an address that is wrong in this folder');
  assert(page().match(/const PRICING = \{[\s\S]*?\};/)[0] === read('index.html').match(/const PRICING = \{[\s\S]*?\};/)[0], 'the amounts');
});

test('one training is free, Pro has no limit, in the words of a teacher', () => {
  const pro = [...main().matchAll(/<li>([^<]*)<\/li>/g)].map(m => m[1]), at = pro.findIndex(l => /^All \d+ courts$/.test(l)); assert(at >= 0 && pro[at + 2] === 'Unlimited trainings' && pro[2] === '1 training: plan your lesson, start it on court, send it by link', pro.join(' | '));
});

test('the page is linked: sitemap, homepage, guide, and its address without a slash', () => {
  assert(read('sitemap.xml').includes('<loc>https://courtdraw.app/pe-teachers/</loc>'), 'sitemap'); assert(/<footer>[\s\S]*href="\/pe-teachers\/"/.test(read('index.html')), 'homepage');
  assert(read('guides/coaching-a-sport-you-have-never-played/index.html').includes('href="/pe-teachers/"'), 'guide'); assert(main().includes('href="/guides/coaching-a-sport-you-have-never-played/"'), 'the link to the guide');
  assert(/from = "\/pe-teachers"\s+to\s+= "\/pe-teachers\/"/.test(read('netlify.toml')), 'netlify.toml');
});

const NO = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }) };
async function open(b, [width, height], { storage = NO, zone = 'Europe/Budapest' } = {}) {
  const phone = width < 600, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block', timezoneId: zone }), asked = [];
  await ctx.addInitScript(s => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, storage);
  await ctx.route(u => u.origin !== BASE, r => { asked.push(new URL(r.request().url()).hostname); return r.abort(); });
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
  const to = await p.evaluate(() => ({ board: [...document.querySelectorAll('nav .btn-primary, .sp-hero .btn-primary, .sp-cta .btn-primary')].map(a => a.getAttribute('href')), courts: [...document.querySelectorAll('.sport')].map(a => a.getAttribute('href')) }));
  assert(to.board.length === 3 && to.board.every(h => h === '/app?courts=1'), to.board.join()); assert(to.courts.join() === SIX.map(c => `/app?court=${c}`).join(), to.courts.join());
  await p.click('.sp-hero .btn-primary'); await p.waitForFunction(() => document.querySelector('#modal-court-picker.open'));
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
    if (zone === 'Europe/London') { await p.click('#toggle-annual'); const to = await p.evaluate(() => [...document.querySelectorAll('.plans a.btn')].map(a => new URL(a.href).pathname + new URL(a.href).search).join(' ')); assert(to === '/app?courts=1 /login.html?checkout=proYearly /login.html?checkout=club', to); }
    assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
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
