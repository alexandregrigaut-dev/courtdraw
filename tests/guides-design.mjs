// The two guides that design a play: each page is what its script writes, a card says "Moves for
// free" only when the play does, the prices are those of the homepage, and it fits on every phone.
//
// Run: node tests/guides-design.mjs [part of a test name]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GUIDES, fileOf, guidePage, plain, playOf } from '../scripts/guides-design.mjs';
import { tried } from './lib/why.mjs';

const require = createRequire(import.meta.url), ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const tests = [], test = (name, fn, only) => tests.push({ name, fn, only }), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const PAGES = GUIDES.map(g => { const html = read(fileOf(g)), main = html.match(/<main[\s\S]*<\/main>/)[0]; return { g, html, main, words: main.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&') }; });

for (const { g, html, main, words } of PAGES) {
  test(`${g.slug}: the page is what the script writes, with the prices of the homepage`, () => {
    assert(guidePage(ROOT, g) === html, `${fileOf(g)} is old: run node scripts/guides-design.mjs`);
    const [, month, year] = read('index.html').match(/EUR: \{ symbol: '€', proMonthly: (\d+), proYearly: (\d+)/);
    assert(words.includes(`It costs €${month} a month or €${year} a year, after 7 days free with a card.`), 'the prices'); assert(!/[{}]|\*\*|\]\(/.test(words), 'a sign that the script should have changed');
    assert((main.match(/class="step">Step \d</g) || []).length === 7 && main.split(`href="${g.board}"`).length === 2, 'seven steps, one button');
  });
  test(`${g.slug}: a card shows the play of its page, and says the truth about moving`, () => {
    const ids = g.steps.flatMap(([, parts]) => parts.flatMap(x => x.plays || [])), { FREE_MOVES } = require(path.join(ROOT, 'scripts/play-pages-data.js')), cards = [...main.matchAll(/<a class="play" href="([^"]+)"><img src="([^"]+)"[^>]*loading="lazy"[^>]*><b>([^<]+)<\/b><span>([^<]+)/g)];
    assert(cards.length === ids.length && ids.length > 2, `${cards.length} cards for ${ids.length} plays`);
    ids.forEach((id, i) => { const [, href, picture, name, says] = cards[i], play = playOf(ROOT, id); assert(href === play.href && name === play.name && fs.existsSync(path.join(ROOT, href, 'index.html')) && picture.includes(id), id); assert(says.startsWith('Moves for free') === FREE_MOVES.includes(id), `${id}: ${says}`); });
    assert(!/<(video|script|animate)\b/.test(main), 'something that moves or loads by itself');
  });
  test(`${g.slug}: questions are the same for search engines, every link has a page, and the site leads here`, () => {
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(x => x['@type'] === 'FAQPage').mainEntity;
    assert(data.length === 4 && g.faqs.every(([q, a], i) => data[i].name === q && data[i].acceptedAnswer.text === plain(a) && words.includes(q) && words.includes(plain(a))), 'they differ');
    for (const [, href] of main.matchAll(/href="(\/[^"?#]*)[^"]*"/g)) assert(href === '/app' || fs.existsSync(path.join(ROOT, href, 'index.html')), `no page: ${href}`);
    const at = `/guides/${g.slug}/`; for (const [f, s] of [['guides/index.html', `href="${at}"`], ['sitemap.xml', `https://courtdraw.app${at}<`], ['llms.txt', `https://courtdraw.app${at})`]]) assert(read(f).split(s).length === 2, `${f} does not lead to it once`);
    for (const s of [`rel="canonical" href="https://courtdraw.app${at}"`, `og:url" content="https://courtdraw.app${at}"`]) assert(html.includes(s), s);
  });
  test(`${g.slug}: from 320 px on nothing is wider than the screen`, async b => {
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [820, 1180], [1366, 768]]) {
      const ctx = await b.newContext({ viewport: { width, height }, isMobile: width < 900, hasTouch: width < 900, serviceWorkers: 'block' }), p = await ctx.newPage(); await ctx.route('**/*', r => r.abort()); await p.setContent(html);
      const got = await p.evaluate(() => { const box = e => e.getBoundingClientRect(); return { wide: document.documentElement.scrollWidth - screen.width, out: [...document.querySelectorAll('.gd *')].filter(e => box(e).right > screen.width + 1).length, low: [...document.querySelectorAll('.gd .play, .gd .go a')].filter(a => box(a).height < 44).length,
        beside: new Set([...document.querySelectorAll('.gd .play')].map(a => Math.round(box(a).left))).size }; });
      assert(got.wide <= 0 && !got.out && !got.low && (width > 560 || got.beside === 1), `${width}: ${JSON.stringify(got)}`); await ctx.close();
    }
  }, 'browser');
}

test('the list of guides is not wider than the smallest phone', async b => {
  const ctx = await b.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await ctx.newPage(); await ctx.route('**/*', r => r.abort()); await p.setContent(read('guides/index.html'));
  const out = await p.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > screen.width + 1).length); assert(!out, `${out} things stick out`); await ctx.close();
}, 'browser');

const only = process.argv[2], run = tests.filter(x => !only || x.name.includes(only)); let bad = 0, ran = 0;
const say = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n')[0]}`); };
for (const x of run.filter(x => !x.only)) try { await x.fn(); say(1, x.name); } catch (e) { say(0, x.name, e); }
for (const engine of run.some(x => x.only) ? (process.env.ENGINES || 'chromium,webkit').split(',').filter(e => e !== 'none') : []) {
  let b;
  try { b = await loadPlaywright()[engine].launch(); } catch (e) { if (process.env.CI) { say(0, engine, e); } else console.log(`  – ${engine} is not here`); continue; }
  for (const x of run.filter(x => x.only)) try { await tried(x, engine, b, b); say(1, `${engine}: ${x.name}`); } catch (e) { say(0, `${engine}: ${x.name}`, e); }
  await b.close();
}
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
