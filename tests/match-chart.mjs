// courtdraw.app/match-chart is printed in posts, so it has to work for good: it
// goes on to Match Chart, with what the address says, and is never the board.
//
// No browser: netlify.toml, sw.js and the links in the pages. What a browser
// does with the address is in tests/works-offline.mjs and tests/click-ids.mjs.
//
// Run: node tests/match-chart.mjs [part of a test name]

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

test('with and without a slash at the end: a temporary redirect to Match Chart', () => {
  const rules = read('netlify.toml').split(/^\[\[redirects\]\]$/m).slice(1).map(block => {
    const value = key => new RegExp(`^\\s*${key}\\s*=\\s*"?([^"\\n]*?)"?\\s*$`, 'm').exec(block.split(/^\[/m)[0])?.[1];
    return { from: value('from'), to: value('to'), status: value('status'), force: value('force'), block };
  });
  assert(rules.length > 30, `only ${rules.length} rules found`);
  const matches = (from, at) => from.endsWith('*') ? at.startsWith(from.slice(0, -1)) : from === at;
  for (const at of ['/match-chart', '/match-chart/']) {
    const rule = rules.find(r => matches(r.from, at));       // Netlify uses the first one
    assert(rule, `no rule for ${at}`);
    assert(rule.to === 'https://matchchart.courtdraw.app/', `${at} goes to ${rule.to}`);
    assert(rule.status === '302', `${at}: ${rule.status}, a browser would remember 301 for good`);
    assert(rule.force === 'true', `${at}: a file of the same name would win`);
    // Netlify hands the query on by itself, unless the rule has a query of its own.
    assert(!/[?]|query/.test(rule.to + rule.block.split(/^\[/m)[0].replace(/^#.*$/gm, '')), `${at}: the query is not kept`);
  }
  assert(!fs.existsSync(path.join(ROOT, '_redirects')), '_redirects comes before netlify.toml');
});

test('the service worker leaves the address alone, and still looks after the board', () => {
  const on = {}, self = { addEventListener: (name, fn) => { on[name] = fn; }, location: { origin: 'https://courtdraw.app' } };
  const nothing = new Promise(() => {}), caches = { match: () => nothing, open: () => nothing };
  vm.runInNewContext(read('sw.js'), { self, caches, URL, Promise, fetch: () => nothing });
  const answers = at => { let did = false; on.fetch({ request: { method: 'GET', mode: 'navigate', url: `https://courtdraw.app${at}` }, respondWith: () => { did = true; }, waitUntil: () => {} }); return did; };
  for (const at of ['/match-chart', '/match-chart/', '/match-chart?utm_source=facebook', '/match-chart/?a=1']) assert(!answers(at), `it answers ${at}`);
  for (const at of ['/app', '/', '/match-charts']) assert(answers(at), `it does not answer ${at}`);
});

test('the card on the board and the footer of the homepage use it', () => {
  const link = (file, words) => [...read(file).matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)].find(m => m[2] === words)?.[1] || '';
  const card = link('courtdraw-app.html', 'Take a look'), foot = link('index.html', 'Match Chart (free)');
  for (const [where, a] of [['card', card], ['footer', foot]]) {
    assert(/href="\/match-chart"/.test(a), `${where}: ${a || 'no link'}`);
    assert(/rel="[^"]*noreferrer/.test(a), `${where}: it says where the visitor comes from`);
  }
  assert(/target="_blank"/.test(card), 'the card must not take the board away');
  const column = read('index.html').split('<h3>CourtDraw</h3>')[1].split('</ul>')[0];
  assert(column.includes('Match Chart (free)'), 'not in the CourtDraw column');
});

test('no sitemap has it, because it is no page of ours', () => {
  const maps = fs.readdirSync(ROOT).filter(f => /^sitemap.*\.xml$/.test(f));
  assert(maps.length, 'no sitemap found');
  for (const f of maps) assert(!read(f).includes('match-chart'), f);
});

const only = process.argv[2];
let bad = 0, ran = 0;
for (const t of tests.filter(t => !only || t.name.includes(only))) {
  ran++;
  try { await t.fn(); console.log(`  ✓ ${t.name}`); } catch (e) { bad++; console.log(`  ✗ ${t.name}\n      ${e.message}`); }
}
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
