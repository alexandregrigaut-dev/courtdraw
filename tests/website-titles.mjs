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
  'guides/how-to-design-a-basketball-play': ['Free Basketball Play Designer: How to Design a Play', 'Design your own basketball play in 7 steps: spacing, first move, second option, what to write on it and how to teach it. With a free play designer.'],
  'guides/how-to-design-a-football-play': ['How to Design a Football Play, with a Free Play Designer', "Design a football play for tackle or flag in 7 steps: formation, routes, the quarterback's first and second look, what to write on it and how to teach it."],
  'field-hockey-tactics-board': ['Field Hockey Tactics Board — Draw & Share Plays | CourtDraw', 'Free field hockey board for coaches. Draw penalty corners, your press and circle attacks, start from a formation, and send it by link. No account.'],
  'padel-tactics-board': ['Padel Tactics Board — Draw & Share Plays | CourtDraw', 'Free padel board for coaches. Draw the lob, the bandeja, balls off the glass and the way to the net with all four players, and send it by link.'],
  'tennis-tactics-board': ['Tennis Tactics Board — Draw & Share Plays | CourtDraw', 'Free tennis board for singles and doubles. Draw serve patterns, rallies and net play, open a ready-made play, and send it by link. No account.'],
  'rugby-union-tactics-board': ['Rugby Tactics Board Online, Free | CourtDraw', 'Free rugby board for coaches. Drag the players, draw lineouts, backs moves and defence, and send a drawing by link. No download, no account.'],
  'american-football-tactics-board': ['Draw Football Plays Online Free: Play Diagrams | CourtDraw', 'Draw American football plays in your browser: routes, runs and blocks. Open a ready-made play or start from a formation. No download, no account.'],
  'handball-tactics-board': ['Handball Tactics Board Online, Free | CourtDraw', 'Draw handball plays in your browser: 6-0 defence, fast break, pivot screen. The players are already on the court. Free on one court, no account.'],
  'netball-tactics-board': ['Netball Tactics Board & Whiteboard Online | CourtDraw', 'Free netball board with all seven positions on the court. Draw a centre pass or a circle feed, or open a ready-made play. No download, no account.'],
  'ice-hockey-tactics-board': ['Ice Hockey Whiteboard Online: Draw Plays Free | CourtDraw', 'Draw hockey plays on a rink in your browser. Open a breakout, a forecheck or a power play and change it. Free on one rink, no download, no account.'],
  'squash-tactics-board': ['Squash Board Online: Draw Court Diagrams Free | CourtDraw', 'Draw squash drills and patterns on a court diagram in your browser. Move the players, add shots and runs, save a picture. Free, no account.'],
  'beach-volleyball-tactics-board': ['Beach Volleyball Board Online: Draw Plays | CourtDraw', 'Free beach volleyball board for coaches. Move both pairs, draw serve, pass and attack, and send the drawing by link. No download, no account.'],
  'roller-hockey-tactics-board': ['Roller Hockey Board Online: Draw Plays Free | CourtDraw', 'Draw roller hockey plays on a rink in your browser. Drag the players, add passes, runs and shots, save a picture. Free on one rink, no account.'],
  'guides/best-tactics-board-apps': ['Best Tactics Board Apps: Free Plans and Prices Compared', "Six tactics boards and CourtDraw side by side: sports, free plan, price, and whether a play moves. And which one suits you, also when it isn't ours."],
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

// Sentences that were wrong against the rules of the sport or against our own board.
// [what may not stand there any more, what stands there instead]
const FACTS = {
  'rugby-union': [[/width view/, 'an accurate full-pitch view'], [/position 7 or 8/, 'back (position 6)'], [/blindside flanker or wing/, 'ball out to the blindside wing'], [/ahead of the pick/, 'the flankers, who stay bound until the ball is out'],
    [/halfback/, 'quick delivery to the scrum-half'], [/rather than advancing/, 'then slides across']],
  'american-football': [[/corner route from the outside receiver/, 'hitch route from the outside receiver with a corner route from the inside receiver'], [/seam/, 'the deep middle between the two safeties'], [/where field goal opportunities end/, 'the defense has less field to cover']],
  squash: [[/T-line/, 'where the short line meets the half-court line'], [/be hit from the T/, 'move the opponent off the T'], [/geometrically true/, 'the same length after each of them'], [/8–10 metres/, 'has to leave the T'], [/aimed at the side wall near the service box/, 'off the front wall, then high onto the side wall']],
  'beach-volleyball': [[/no teammate/, 'only one partner'], [/signals to the setter/, 'signals to the partner behind them']],
  'roller-hockey': [[/smaller (?:surface|boards|competitive)/, 'a hard floor instead of ice'], [/(?:goalkeeper|goalie) carries/, 'a defender carries the puck']],
  'table-tennis': [[/40%|off guard|table edge/, "The spin pulls the return towards the server's backhand"], [/Short push/, 'Short backspin serve']],
  racquetball: [[/across the ceiling/, 'hit high onto one side wall first'], [/effective as passing shots/, 'Both are defensive shots'], [/specific height/, 'add the height as a text']],
  'beach-tennis': [[/beyond the sideline/, 'close to the sideline'], [/body, and T/, 'between the two receivers']],
  padbol: [[/1–1\.5 metres/, 'stand close to the net and next to each other'], [/ball struck at the side glass/, 'an attacking ball that bounces, touches the side glass']],
  korfball: [[/defender's back to the post|[Dd]efender-dodging/, "within arm's length, nearer to the post"], [/creating a screen/, 'one is ready for the rebound'], [/thirty seconds/, 'where the same four stand when they defend']],
  'water-polo': [[/1-3-2/, '4-2 formation'], [/inside the 2-metre area/, 'Check the 2-metre rule of your competition'], [/20 seconds/, 'The power play is over in seconds']],
  fistball: [[/libero/, 'who receives'], [/one bounce allowed per side/, 'the ball may bounce once before each contact']],
  'rugby-league': [[/Tackle 6/, 'hand the ball over at the sixth'], [/13 players closing/, 'ten metres back from the play-the-ball'], [/one marker, two flanking/, 'up to two markers']],
  'gaelic-football': [[/under 45m/, 'beyond the 40-metre arc'], [/corner-backs who recycle/, 'the space just beyond the arc'], [/defining tactical debate/, 'three players in the other half']],
  hurling: [[/behind the midfield line/, 'between the half-back line and the full-back line'], [/defensive wall/, 'for the rebound']],
  'australian-rules': [[/before the umpire bounces|Centre Bounce/, 'now throws the ball up'], [/key forwards in the forward pockets/, 'two pockets for the ground ball'], [/goal square pocket/, 'a back pocket']],
  'beach-soccer': [[/over walls|around the wall|wall position/, 'a wall is not allowed'], [/no-bounce preference/, 'does not roll well on sand']],
  'beach-handball': [[/two defenders flanking the goalkeeper area/, 'a team defends with three players and the goalkeeper'], [/360-degree movement/, 'worth two points']],
  floorball: [[/circle approach|shooting circle/, 'in front of the goal comes first'], [/long throw or kick/, 'has to touch the floor before the centre line'], [/2-2-1/, 'formation is 2-1-2']],
  'indoor-hockey': [[/end (?:boards|wall)|side and back boards/, 'There are none behind the goals'], [/1-2-2|two forwards/, '2-2-1 in front of the goalkeeper'], [/struck at 45/, 'it is pushed, not hit']],
};
for (const [sport, list] of Object.entries(FACTS)) test(`${sport}: the page fits the rules of the sport and our board`, () => {
  const html = read(`${sport}-tactics-board/index.html`), wrong = [];
  for (const [no, yes] of list) { if (no.test(html)) wrong.push(`still there: ${no}`); if (!html.includes(yes)) wrong.push(`missing: ${yes}`); }
  // The players stand on the court already, and runs are dashed as in our plays.
  for (const no of [/from blank court/i, /tokens into position/, /solid arrows for passes and runs/, /arrows for passes and runs/]) if (no.test(html)) wrong.push(`still there: ${no}`);
  const arrows = [...html.matchAll(/solid arrows for ([a-z ]+) and dashed arrows for ([a-z ]+?)(?=,)/g)].map(m => m[0]);
  // Google reads the same about the arrows as the coach, in the steps, the answer and its data.
  // The pages with a play at the top have their own words for it: tests/ad-pages.mjs.
  if (html.includes('ad-hero')) { if (!/Solid arrows show passes, dashed arrows show (?:routes and )?runs\./.test(html)) wrong.push('arrows'); }
  else if (arrows.length !== 3 || new Set(arrows).size !== 1) wrong.push(`arrows: ${arrows.join(' / ')}`);
  for (const g of ['scripts/generate-seo-pages.py', 'scripts/generate-seo-pages.js']) {
    const t = read(g), from = t.search(new RegExp(`['"]?slug['"]?: '${sport}'`)), next = t.slice(from + 9).search(/\n  \{\n\s*['"]?slug/), own = t.slice(from, next < 0 ? undefined : from + 9 + next).replace(/\\'/g, "'");
    if (from < 0) wrong.push(`${g} has no ${sport}`);
    for (const [no, yes] of list) { if (no.test(own)) wrong.push(`${g} still writes ${no}`); if (!own.includes(yes)) wrong.push(`${g} does not write: ${yes}`); }
  }
  assert(!wrong.length, wrong.join('\n      '));
});

test('no old sport page says what nobody has measured', () => {
  const wrong = [];
  for (const d of fs.readdirSync(ROOT).filter(d => d.endsWith('-tactics-board'))) { const t = read(`${d}/index.html`); if (!t.includes('ad-hero')) for (const m of t.matchAll(/\d+% of|unlike any other|Works on iPad|make fewer (?:positioning )?errors|automatically in matches|most (?:analysed|decisive|explosive|entertaining|productive) (?:decision|in any|set|transitions)[^.]*|more goals than[^.]*|only available at elite/g)) wrong.push(`${d}: ${m[0]}`); }
  assert(!wrong.length, wrong.join('\n      '));
});

const only = process.argv[2];
let failed = 0;
for (const { name, fn } of tests.filter(t => !only || t.name.includes(only))) {
  try { await fn(); console.log(`  ok    ${name}`); } catch (e) { failed++; console.log(`  FAIL  ${name}\n        ${e.message.slice(0, 600)}`); }
}
console.log(`\n${failed ? `${failed} failed` : 'all passed'}`);
process.exit(failed ? 1 : 0);
