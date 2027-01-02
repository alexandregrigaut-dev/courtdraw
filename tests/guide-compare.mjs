// The guide that compares six tools with CourtDraw: what it says about us is counted,
// what it says about others has a date and a link, and its table can be read on a phone.
//
// Run: node tests/guide-compare.mjs [part of a test name]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { DESCRIPTION, GUIDE_FILE, MAKERS, READ, TITLE, guidePage, plain, textsOf } from '../scripts/guide-compare.mjs';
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
const page = read(GUIDE_FILE), main = page.match(/<main[\s\S]*<\/main>/)[0], t = textsOf(ROOT), words = main.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');

test('the page is what the script writes, with the numbers of today', () => {
  assert(guidePage(ROOT) === page, `${GUIDE_FILE} is old: run node scripts/guide-compare.mjs`);
  const library = require(path.join(ROOT, 'tactics-library.js')), sports = new Set(library.map(p => p.sport)).size;
  assert(words.includes(`${library.length} ready-made plays, at least five in every sport,`) && words.includes(`Open all ${library.length} ready-made plays, and watch two in each of ${sports} sports move.`), 'the numbers of plays');
  const now = JSON.parse(read('index.html').match(/EUR: \{ symbol: '€', proMonthly: (\d+), proYearly: (\d+), club: (\d+)/).slice(1).join().replace(/^.*$/, '[$&]'));
  for (const s of [`€${now[0]} a month or €${now[1]} a year`, `One play of your own moves for free; with Pro, for €${now[1]} a year, all of them move and so do all ready-made plays.`, `Club costs €${now[2]} a year`]) assert(words.includes(s), s);
  assert(TITLE.length < 60 && DESCRIPTION.length < 155, `${TITLE.length}, ${DESCRIPTION.length}`);
});

test('what it says about others: a date, a link to every maker, no logo, and nothing that we dropped', () => {
  assert(words.includes(`Read on the makers' own pages on ${READ}.`) && words.includes(`Prices and plans were read on ${READ}.`), 'the date'); assert(main.indexOf('</table>') < main.indexOf(`pages on ${READ}`) && main.indexOf(`pages on ${READ}`) < main.indexOf('Which one is right'), 'the date stands under the table');
  for (const [name, href] of Object.entries(MAKERS)) assert(main.includes(`${name === 'Ice Hockey Systems' ? '' : '<th role="rowheader" scope="row">'}<a class="maker" href="${href}" rel="nofollow noopener"`), name);
  const out = [...main.matchAll(/<a [^>]*href="https?:[^>]*>/g)].map(m => m[0]); assert(out.every(a => a.includes('rel="nofollow noopener"')), out.find(a => !a.includes('nofollow'))); assert(!/<(img|svg|picture)\b/.test(main), 'a picture');
  for (const no of [/under a minute/i, /whiteboard/i, /drawing app/i, /video (?:analysis|software)/i]) assert(!no.test(page.slice(page.indexOf('<main'), page.indexOf('sp-related'))), `still there: ${no}`);
});

test('the five questions are the same for search engines', () => {
  const data = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(x => x['@type'] === 'FAQPage').mainEntity;
  assert(data.length === 5 && t.faqs.every(([q, a], i) => data[i].name === q && data[i].acceptedAnswer.text === plain(a) && words.includes(q) && words.includes(plain(a))), 'they differ');
});

test('/compare/ leads to it', () => assert(read('compare/index.html').split('href="/guides/best-tactics-board-apps/"').length === 3, 'in the text and among the related pages'));

test('from 320 px on nothing is wider than the screen; on a phone every tool is a card', async b => {
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [820, 1180], [1366, 768]]) {
    const ctx = await b.newContext({ viewport: { width, height }, isMobile: width < 900, hasTouch: width < 900, serviceWorkers: 'block' }), p = await ctx.newPage(); await ctx.route('**/*', r => r.abort()); await p.setContent(page);
    const got = await p.evaluate(() => { const rows = [...document.querySelectorAll('.gc tbody tr')], box = e => e.getBoundingClientRect();
      return { wide: document.documentElement.scrollWidth - screen.width, cards: box(rows[0].children[1]).top >= box(rows[0].children[0]).bottom - 1, head: document.querySelector('.gc thead').offsetHeight > 0, cut: [...document.querySelectorAll('.gc td, .gc th')].filter(c => c.scrollWidth > c.clientWidth + 1).length,
        label: getComputedStyle(rows[1].children[3], '::before').content, low: [...document.querySelectorAll('.gc .go a')].filter(a => box(a).height < 44).length }; });
    const phone = width <= 720; assert(got.wide <= 0 && !got.cut && !got.low && got.cards === phone && got.head === !phone && (!phone || got.label === '"Paid, from"'), `${width}: ${JSON.stringify(got)}`); await ctx.close();
  }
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
