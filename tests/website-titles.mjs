// What a search result shows of our sport pages: a title and a description that fit, the same
// in all places of the page and in its generator. Old addresses of plays lead to the page that
// explains the same play. And futsal is played with touchlines, not with boards.
//
// Run: node tests/website-titles.mjs [part of a test name]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const PAGES = {
  'rugby-union-tactics-board': ['Rugby Tactics Board Online, Free | CourtDraw', 'Free rugby board for coaches. Drag the players, draw lineouts, backs moves and defence, and send a drawing by link. No download, no account.'],
  'american-football-tactics-board': ['Draw Football Plays Online Free: Play Diagrams | CourtDraw', 'Draw American football plays in your browser: routes, runs and blocks. Open a ready-made play or start from a formation. No download, no account.'],
  'handball-tactics-board': ['Handball Tactics Board Online, Free | CourtDraw', 'Draw handball plays in your browser: 6-0 defence, fast break, pivot screen. The players are already on the court. Free on one court, no account.'],
  'netball-tactics-board': ['Netball Tactics Board & Whiteboard Online | CourtDraw', 'Free netball board with all seven positions on the court. Draw a centre pass or a circle feed, or open a ready-made play. No download, no account.'],
  'ice-hockey-tactics-board': ['Ice Hockey Whiteboard Online: Draw Plays Free | CourtDraw', 'Draw hockey plays on a rink in your browser. Open a breakout, a forecheck or a power play and change it. Free on one rink, no download, no account.'],
  'squash-tactics-board': ['Squash Board Online: Draw Court Diagrams Free | CourtDraw', 'Draw squash drills and patterns on a court diagram in your browser. Move the players, add shots and runs, save a picture. Free, no account.'],
  'beach-volleyball-tactics-board': ['Beach Volleyball Board Online: Draw Plays | CourtDraw', 'Free beach volleyball board for coaches. Move both pairs, draw serve, pass and attack, and send the drawing by link. No download, no account.'],
  'roller-hockey-tactics-board': ['Roller Hockey Board Online: Draw Plays Free | CourtDraw', 'Draw roller hockey plays on a rink in your browser. Drag the players, add passes, runs and shots, save a picture. Free on one rink, no account.'],
  'guides/best-tactics-board-apps': ['Best Tactics Board Apps for Coaches: How to Choose', 'Whiteboard, drawing app, video software or tactics board: what each one does well, where it falls short, and what to check before you choose.'],
  compare: ['Compare Tactics Boards: Sports, Video, Install', 'Choosing a tactics board? See what to check first: your sports, sharing, video and what your club needs, before you start with one.'],
};
const plain = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
const all = (html, re) => [...html.matchAll(re)].map(m => plain(m[1]));

for (const [dir, [title, text]] of Object.entries(PAGES)) test(`${dir}: title and description fit and are the same everywhere`, () => {
  const html = read(`${dir}/index.html`), head = html.slice(0, html.indexOf('</head>'));
  assert(title.length < 60 && text.length > 70 && text.length < 155, `${title.length} and ${text.length} characters`);
  const titles = all(head, /<title>(.*?)<\/title>/g).concat(all(head, /(?:og|twitter):title" content="(.*?)"/g));
  const texts = all(head, /(?:name="|og:|twitter:)description" content="(.*?)"/g);
  assert(titles.length === 3 && titles.every(t => t === title), titles.join(' / '));
  assert(texts.length === 3 && texts.every(t => t === text), texts.join(' / '));
});

test('no two pages of the site have the same title or description', () => {
  const seen = new Map(), twice = [];
  for (const m of read('sitemap.xml').matchAll(/<loc>https:\/\/courtdraw\.app(\/.*?)<\/loc>/g)) {
    const f = m[1].endsWith('/') ? `${m[1]}index.html` : m[1]; if (!fs.existsSync(path.join(ROOT, f))) continue;
    const html = read(f);
    for (const s of [...all(html, /<title>(.*?)<\/title>/g).slice(0, 1), ...all(html, /name="description" content="(.*?)"/g)]) { if (seen.has(s)) twice.push(`${f} and ${seen.get(s)}: ${s}`); seen.set(s, f); }
  }
  assert(seen.size > 200 && !twice.length, twice.join('\n'));
});

test('the generators of the sport pages write the same words', () => {
  for (const g of ['scripts/generate-seo-pages.py', 'scripts/generate-seo-pages.js']) for (const [dir, words] of Object.entries(PAGES)) {
    if (/-tactics-board$/.test(dir)) for (const w of words) assert(read(g).includes(`'${w}'`), `${g}, ${dir}: ${w}`);
  }
});

test('old addresses of plays lead to the page that explains the same play', () => {
  const { OLD_PLAYS } = require(path.join(ROOT, 'netlify/functions/_old-plays.js')), { pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
  for (const [id, to] of Object.entries({
    fieldhockey_pc_variation: '/plays/field-hockey/penalty-corner/', fieldhockey_short_corner_variant: '/plays/field-hockey/penalty-corner/',
    rugby_blitz_defence: '/plays/rugby-union/blitz-defence/', rugby_lineout: '/plays/rugby-union/off-the-top-lineout/',
    basketball_spain_pr: '/plays/basketball/spain-pick-and-roll/', basketball_inbound: '/plays/basketball/baseline-out-of-bounds-box/', basketball_blob: '/plays/basketball/baseline-out-of-bounds-box/',
  })) {
    assert(OLD_PLAYS[id] && pageOf(OLD_PLAYS[id]) === to, `${id} leads to ${OLD_PLAYS[id] ? pageOf(OLD_PLAYS[id]) : 'the library'}`);
    assert(fs.existsSync(path.join(ROOT, to, 'index.html')), `${to} does not exist`);
  }
});

test('futsal has touchlines, no boards', () => {
  const wrong = [];
  for (const f of ['futsal-tactics-board/index.html', 'scripts/generate-seo-pages.py', 'scripts/generate-seo-pages.js']) for (const m of read(f).matchAll(/[^.<>]*(?:live off the boards|ball against the boards)[^.<>]*/g)) wrong.push(`${f}: ${m[0].trim()}`);
  assert(!wrong.length, wrong.join('\n'));
  assert(read('futsal-tactics-board/index.html').includes('trap the ball at the touchline.'), 'the press ends nowhere');
});

const only = process.argv[2];
let failed = 0;
for (const { name, fn } of tests.filter(t => !only || t.name.includes(only))) {
  try { await fn(); console.log(`  ok    ${name}`); } catch (e) { failed++; console.log(`  FAIL  ${name}\n        ${e.message.slice(0, 600)}`); }
}
console.log(`\n${failed ? `${failed} failed` : 'all passed'}`);
process.exit(failed ? 1 : 0);
