/**
 * tests/every-sport.mjs: there are ready-made plays for every sport, at least five
 * in each. The pages say so, it is true, and no page, no text in the app and no
 * e-mail names another number of plays, or of sports with plays, than the library has.
 *
 * Usage:  node tests/every-sport.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LIBRARY = require('../tactics-library.js'), { SPORTS, FREE_MOVES } = require('../scripts/play-pages-data.js');
const tests = [], test = (name, run) => tests.push([name, run]), assert = (ok, why) => { if (!ok) throw new Error(why); };
const none = list => assert(!list.length, `${list.length}: ${[...new Set(list)].slice(0, 20).join(' | ')}`);
const files = (dir = '.') => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(f => (/^(node_modules|tests|match-chart|\.)/.test(f.name) ? [] : f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));

// ── It is true ──────────────────────────────────────────────────────────────
const LEAST = 5;
test('every sport has at least five plays, and every sport page belongs to one of them', () => {
  const count = {}; for (const p of LIBRARY) count[p.sport] = (count[p.sport] || 0) + 1;
  none(Object.entries(count).filter(([, n]) => n < LEAST).map(([s, n]) => `${s}: ${n}`));
  const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('-tactics-board')).map(f => f.replace('-tactics-board', ''));
  none(pages.filter(p => !count[SPORTS[p]]).map(p => `${p} has no plays`)); assert(pages.length === Object.keys(count).length, `${pages.length} pages, ${Object.keys(count).length} sports with plays`);
  // Every court of the app, too: a new court needs its plays before it comes.
  const app = read('courtdraw-app.html'), at = app.indexOf('const COURTS = ['), courts = [...app.slice(at, app.indexOf('\n];', at)).matchAll(/^\s*\{?\s*id:\s*'(\w+)'/gm)].map(m => m[1]).filter(c => c !== 'whiteboard');
  const base = id => id.replace(/_(singles|doubles|full|half)$/, ''), has = new Set(LIBRARY.map(p => base(p.courtId))); assert(courts.length > 30, `${courts.length} courts`);
  none(courts.filter(c => !has.has(base(c))));
});
test('the page of every sport shows its plays, the two free ones first, and does not send you away for them', () => {
  const wrong = [];
  for (const [page, sport] of Object.entries(SPORTS)) {
    const t = read(`${page}-tactics-board/index.html`), list = (t.match(/<section class="sp-section sp-plays">[\s\S]*?<\/section>/) || [''])[0], ids = [...new Set([...list.matchAll(/\/app\?play=(\w+)/g)].map(m => m[1]))];
    if (ids.length < LEAST) wrong.push(`${page}: ${ids.length} plays`);
    if (!FREE_MOVES.includes(ids[0]) || (sport !== 'Football' && !FREE_MOVES.includes(ids[1]))) wrong.push(`${page}: not the free ones first`);
    if (/Browse ready-made plays|The Community Library has/.test(t)) wrong.push(`${page}: still sends you to the Community Library for plays`);
    if (/no (?:ready-made )?plays (?:yet|for)|plays are on the way|plays (?:are )?coming soon/i.test(t)) wrong.push(`${page}: says that there are none`);
  }
  none(wrong);
  assert(!/plays are on the way|comm-soon/i.test(read('courtdraw-app.html')), 'the app still has the card of a sport without plays');
});

// ── The pages say it ────────────────────────────────────────────────────────
const SAYS = {
  'index.html': ['<p>Ready-made plays for every sport, at least five in each.', '<li>Change all ', 'ready-made plays, at least five in every sport</li>'],
  'plays/index.html': ['<p class="pl-when">Ready-made plays for every sport, at least five in each.', '<meta name="description" content="Ready-made plays for every sport, at least five in each'],
  'sports/index.html': ['There are ready-made plays for every sport, at least five in each.'],
  'compare/index.html': ['ready-made plays to open, at least five in every sport,'],
  'clubs/index.html': ['ready-made plays for every sport, at least five in each'],
  'pe-teachers/index.html': ['<li>Change every ready-made play, at least five per sport</li>'],
  'community.html': ['<p>Ready-made plays for every sport, at least five in each.'],
  'llms.txt': ['ready-made plays for every sport, at least five in each'],
  'courtdraw-app.html': ['<div class="pw-feat-sub">at least five in every sport, new ones added regularly</div>'],
};
test('the homepage, the Pro window and the pages of the list say: for every sport, at least five in each', () => {
  none(Object.entries(SAYS).flatMap(([f, parts]) => parts.filter(p => !read(f).includes(p)).map(p => `${f}: ${p}`)));
});
// Our ads say how many plays there are: the pages they lead to say it where the plays are.
test('the pages our ads lead to name the number of plays and of sports, in the part with the plays', () => {
  const want = `<p>${LIBRARY.length} ready-made plays in ${new Set(LIBRARY.map(p => p.sport)).size} sports, at least five in each. `;
  none(['basketball-tactics-board', 'football-tactics-board', 'pe-teachers'].filter(p => !(read(`${p}/index.html`).match(/<section class="sp-section sp-plays">[\s\S]*?<\/section>/) || [''])[0].includes(want)));
  assert(read('index.html').includes(`<h2>${LIBRARY.length} Plays, Step by Step</h2>`), 'the homepage');
});
test('the descriptions for search engines stay short enough to be shown', () => {
  none(['plays/index.html'].flatMap(f => [...read(f).matchAll(/<meta (?:name|property)="(?:description|og:description|twitter:description)" content="([^"]*)"/g)].filter(m => m[1].length > 160).map(m => `${f}: ${m[1].length}`)));
});

// ── No other number ─────────────────────────────────────────────────────────
const PLAYS = LIBRARY.length, IN = new Set(LIBRARY.map(p => p.sport)).size, FREE = FREE_MOVES.length;
// A number of plays from 40 on is always the number of the library: smaller ones are
// saved plays, free ones and those of one sport. The plays of others are never counted here.
export function wrongNumbers(text, plays = PLAYS, sports = IN) {
  const t = text.replace(/<(style|svg)\b[\s\S]*?<\/\1>/g, '').replace(/&nbsp;/g, ' '), out = [];
  for (const m of t.matchAll(/\b(\d{2,4})\+?(?: |<[^>]{1,40}>)+(?:(?:ready-made|coaching|animated|free|different|sports) )*plays\b/gi)) if (+m[1] >= 40 && +m[1] !== plays) out.push(m[0]);
  for (const m of t.matchAll(/\bAll (?:sports \()?(\d{2,4})(?= plays|\))/g)) if (+m[1] !== plays) out.push(m[0]);
  for (const m of t.matchAll(/(?<!\bdraw )\bplays?,? (?:free )?(?:in|for|across) (?:each of )?(\d+)(?: sports| of (?:them|these))/gi)) if (+m[1] !== sports) out.push(m[0]);
  for (const m of t.matchAll(/\b(?:two|2|five)(?: plays)? (?:in|for) each of (\d+)/gi)) if (+m[1] !== sports) out.push(m[0]);
  for (const m of t.matchAll(/\b(\d+) of them move free/g)) if (+m[1] !== FREE) out.push(m[0]);
  return out;
}
test('no public page, no text in the app and no e-mail names another number', () => {
  const all = files().filter(f => /\.(html|txt|json|xml|webmanifest)$/.test(f) || /^(netlify|src)\/.*\.js$/.test(f)).filter(f => !/^(docs|scripts|match-day\/)/.test(f) && !/package(-lock)?\.json$/.test(f));
  assert(all.length > 300, `${all.length} files`); for (const f of ['index.html', 'courtdraw-app.html', 'llms.txt', 'netlify/functions/send-email.js', 'guides/best-tactics-board-apps/index.html']) assert(all.includes(f), `${f} is not looked at`);
  none(all.flatMap(f => wrongNumbers(read(f)).map(w => `${f}: ${w}`)));
});
// A page that comes from another branch brings the old number along, and nothing clashes.
test('the board is for the same number of sports on every page (the terms wait for their own day)', () => {
  none(files().filter(f => /\.html$|^llms\.txt$/.test(f) && f !== 'terms.html' && !/^(docs|scripts)\//.test(f)).flatMap(f => [...read(f).matchAll(/\b(3\d) sports\b|sports directory\]\([^)]*\) for all (\d+)/g)].filter(m => +(m[1] || m[2]) !== IN).map(m => `${f}: ${m[0]}`)));
});
test('the e-mails count when they are sent: no number of plays is typed in', () => {
  const t = read('netlify/functions/send-email.js'); none([...t.matchAll(/\b\d{2,}\b (?:ready-made )?plays\b|plays (?:in|across) \d+/g)].map(m => m[0]));
  assert((t.match(/\$\{LIBRARY\.length\}/g) || []).length >= 6, 'the e-mails do not count the library');
});
test('the look finds old numbers, in all the ways they are written', () => {
  for (const s of ['190 ready-made plays in 15 of them', 'two in each of 15 sports', '2 plays in each of 28 sports move', 'With Pro, all 190 plays move.', 'All sports (190)', 'plays in 15 sports', '<b>190</b> plays', '5 of them move free', '200+ ready-made plays', 'plays across 15 sports'])
    assert(wrongNumbers(s).length, `not found: ${s}`);
  for (const s of ['3 saved plays', `${PLAYS} ready-made plays in ${IN} of them`, '20 plays', 'more than 140 ready-made animated drills', '38 courts for 33 sports', 'Basketball (19)']) assert(!wrongNumbers(s).length, `wrongly found: ${s}`);
});

let failed = 0;
for (const [name, run] of tests) { try { await run(); console.log(`  ✓ ${name}`); } catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message.slice(0, 1500)}`); } }
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
