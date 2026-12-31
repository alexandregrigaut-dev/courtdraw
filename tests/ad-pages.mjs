// The two pages our ads lead to: /basketball-tactics-board/ and
// /football-tactics-board/. What they promise is compared with the app's own
// lists, and the first screen is measured on a phone.
//
// Run: node tests/ad-pages.mjs [part of a test name]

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
function none(found) { if (found.length) throw new Error(`${found.length}: ${found.slice(0, 6).join(' | ')}`); }
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const { PLAY_PAGES, addressOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const PLAYS = require(path.join(ROOT, 'tactics-library.js')), { COURTS } = require(path.join(ROOT, 'scripts/court-count.js'));
const { getFormations } = await import(pathToFileURL(path.join(ROOT, 'src/sports-config.js')));
const text = s => s.replace(/<(style|svg|script)\b[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const PAGE = {
  basketball: { court: 'basketball_half', play: 'basketball_pick_and_roll', h1: 'Basketball Tactics Board and Play Designer', title: 'Basketball Tactics Board | Free Online Coaching Board', button: 'Start Drawing Free', last: 'Start Drawing Basketball Plays Free', price: '(about $7 or $59)',
    order: ['pick_and_roll', 'give_and_go', 'horns', 'pass_and_cut', '23_zone', 'baseline_box'], kept: ['Half-Court Offense', 'Zone Defense', 'Transition and Fast Break', 'Set Plays: BLOB and SLOB'], intro: "Basketball's pace", never: /touchline|\bpitch|customise|defence|centre/i },
  football: { court: 'football_full', play: 'football_overlap_left', h1: 'Football Tactics Board and Formation Maker', title: 'Football Tactics Board & Formation Maker | Free Online', button: 'Set Up Your Team Free', last: 'Start Drawing Football Plays Free', price: '(about £5 or £45)',
    order: ['overlap_left', 'high_press', 'build_up', 'counter_3v2', 'give_and_go', 'corner_near_post'], kept: ['Formation and Shape', 'High Press and Pressing Triggers', 'Build-Up Play', 'Set Pieces'], intro: 'Football tactics exist', never: /sideline|\bdefense|\bcenter|half-court|one court/i },
};
for (const [sport, want] of Object.entries(PAGE)) {
  const file = `${sport}-tactics-board/index.html`, page = () => read(file), main = () => page().match(/<main>[\s\S]*<\/main>/)[0];
  test(`${sport}: what Google knows stays, and the new title and words are there`, () => {
    const s = page(); assert(s.includes(`<link rel="canonical" href="https://courtdraw.app/${sport}-tactics-board/" />`), 'canonical');
    for (const re of [/<title>([^<]*)</, /og:title" content="([^"]*)"/, /twitter:title" content="([^"]*)"/]) assert(text(s.match(re)[1]) === want.title, s.match(re)[1]);
    const about = [/name="description" content="([^"]*)"/, /og:description" content="([^"]*)"/, /twitter:description" content="([^"]*)"/].map(re => s.match(re)[1]); assert(new Set(about).size === 1 && about[0].length <= 160, about.join('\n'));
    const h1 = [...s.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)]; assert(h1.length === 1 && text(h1[0][1]) === want.h1, 'H1');
    const h2 = [...s.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(m => text(m[1])); none(want.kept.filter(h => !h2.includes(h)));
    const h3 = [...s.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map(m => text(m[1])); none([`Is there a free ${sport} tactics board?`, `How do I draw ${sport} plays online?`, 'Does it work on iPad and offline?'].filter(h => !h3.includes(h)));
    assert((s.match(/class="related-link"/g) || []).length === 13, 'a related link is lost');
  });
  test(`${sport}: the parts come in the agreed order`, () => {
    const s = main(), at = ['sp-hero', 'sp-benefits', 'sp-how', 'sp-plays', 'sp-plans', 'sp-content', 'sp-faq', 'sp-related', 'sp-cta'].map(c => s.search(new RegExp(`<section class="[^"]*${c}`))); assert(at.every((a, i) => a > (at[i - 1] ?? -1)), at.join());
    assert(text(s.match(/sp-body">([\s\S]*?)<\/p>/)[1]).startsWith(want.intro), 'the intro is not on top of the coaching part'); assert(!text(s.match(/<section class="sp-hero[\s\S]*?<\/section>/)[0]).includes(want.intro), 'the intro is still on the first screen');
  });
  test(`${sport}: the questions a search engine reads are the ones on the page`, () => {
    const data = JSON.parse(page().match(/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'], faq = data.find(g => g['@type'] === 'FAQPage').mainEntity.map(q => [q.name, q.acceptedAnswer.text]);
    const seen = [...main().matchAll(/<div class="faq-item">\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => [text(m[1]), text(m[2])]); assert(seen.length === 5 && JSON.stringify(faq) === JSON.stringify(seen), JSON.stringify([faq, seen]));
  });
  test(`${sport}: every promise is what the app does`, () => {
    const s = text(main()); none([...s.matchAll(/38\+|60 seconds|single tap|Free forever|Covers:|Browse All Sports|side by side|solid arrows? for passes and runs/gi)].map(m => m[0])); none([...text(page()).matchAll(new RegExp(want.never, 'gi'))].map(m => m[0]));
    assert(s.includes(`All ${COURTS} courts${sport === 'football' ? ' and pitches' : ''}`), 'the number of courts'); assert(s.includes(want.price) && /€6 a month or €49 a year/.test(s), 'the price');
    const six = [...main().matchAll(/class="play-card-name"><a href="([^"]+)"/g)].map(m => (PLAY_PAGES.find(p => addressOf(p) === m[1]) || { id: m[1].replace(/^\/play\//, '') }).id); assert(six.join() === want.order.map(p => `${sport}_${p}`).join() && six.length === 6, six.join());
    if (sport === 'basketball') assert(PLAYS.filter(p => p.sport === 'Basketball' && want.order.includes(p.id.replace('basketball_', ''))).every(p => p.courtId === 'basketball_half'), 'not all on the half court');
    else { const names = getFormations('football_full').map(f => f.name); assert(names.every(n => s.includes(n)) && [...main().matchAll(/<li[^>]*class="[^"]*chip[^"]*"[^>]*>([^<]*)</g)].map(m => m[1]).join() === names.join(), 'the formations'); }
    const prices = read('index.html'), of = c => prices.match(new RegExp(`${c}: \\{[^}]*proMonthly: (\\d+)[^}]*proYearly: (\\d+)`)).slice(1).join(); assert(of('EUR') === '6,49' && of(sport === 'football' ? 'GBP' : 'USD') === want.price.match(/\d+/g).join(), 'the price in the app is another');
  });
  test(`${sport}: the buttons open the right board`, () => {
    const s = main(), to = [...s.matchAll(/<a href="([^"]+)" class="btn btn-primary[^>]*>([\s\S]*?)<\/a>/g)].map(m => `${m[1]} ${text(m[2])}`); assert(to.length === 2 && to.every(t => t === `/app?court=${want.court} ${want.button}`), to.join(' | '));
    assert(new RegExp(`<section class="sp-hero[\\s\\S]*href="/app\\?play=${want.play}"[\\s\\S]*?</section>`).test(s), 'the ready-made play'); assert(!page().includes('courtdraw-app.html?court='), 'an old address'); assert(text(s.match(/<section class="[^"]*sp-cta[\s\S]*?<h2[^>]*>([\s\S]*?)<\/h2>/)[1]) === want.last, 'the last heading');
  });
  test(`${sport}: the first screen, from a small phone to a computer`, async b => {
    for (const [w, h, upright] of [[360, 740, 1], [390, 844, 1], [768, 1024, 0], [1280, 760, 0]]) {
      const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route(u => u.origin !== BASE, r => r.abort()); const wrong = []; p.on('pageerror', e => wrong.push(e.message)); await p.goto(`${BASE}/${sport}-tactics-board/`);
      const got = await p.evaluate(() => { const c = document.getElementById('pc-bar'); if (c) c.remove(); const l = [...document.querySelectorAll('.device > svg')].filter(s => s.getBoundingClientRect().width), r = l[0].getBoundingClientRect(), btn = document.querySelector('.sp-hero .btn-primary').getBoundingClientRect();
        return { n: l.length, alt: l[0].closest('[aria-label]').getAttribute('aria-label'), top: r.top, high: r.height, wide: r.width, over: document.documentElement.scrollWidth - innerWidth, btn: [btn.bottom, btn.height], letters: [...l[0].querySelectorAll('text')].map(t => { const b = t.getBoundingClientRect(); return b.width > 0 && b.left >= r.left && b.right <= r.right && b.top >= r.top && b.bottom <= r.bottom; }) }; });
      assert(got.n === 1 && /CourtDraw/.test(got.alt), `${w}: ${got.n} pictures`); assert(got.over <= 0, `${w}: ${got.over} px too wide`); assert(got.top + got.high / 2 <= h, `${w}: half of the picture is at ${got.top + got.high / 2} of ${h}`);
      assert(got.btn[0] < h && got.btn[1] >= 44, `${w}: the button`); assert(got.letters.length > 4 && got.letters.every(Boolean), `${w}: a player is cut off`); if (sport === 'football') assert(upright || got.wide > got.high, `${w}: the wrong way up`); assert(!wrong.length, wrong.join()); await p.close();
    }
  }, 'browser');
}
test('the old generators leave these two pages alone', () => { for (const f of ['scripts/generate-seo-pages.js', 'scripts/generate-seo-pages.py']) assert(/AD_PAGES = [\[(]'basketball', 'football'/.test(read(f)), f); });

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
