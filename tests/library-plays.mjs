// The plays of the library, checked against the rules of their sport: who stands
// where, what each arrow means, and that a pass starts where the ball is.
// The file the app reads is made from scripts/library-plays.txt.
//
// Run: node tests/library-plays.mjs [part of a test name]

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const all = wrong => assert(!wrong.length, `${wrong.length}: ${wrong.join('; ')}`);

const PLAYS = require(path.join(ROOT, 'tactics-library.js'));
const { PLAY_PAGES, SPORTS, addressOf, pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const COURTS = require(path.join(ROOT, 'src/court-svgs.js'));
const { playToSvg } = require(path.join(ROOT, 'netlify/functions/_play-render.js'));
const px = t => ({ ...t, x: t.pct[0] * 1000, y: t.pct[1] * 600 });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const at = t => `${t.team} ${t.label} (${Math.round(t.x)},${Math.round(t.y)})`;
const pt = ([x, y]) => ({ x, y });

test('every sport has at least five plays and the 130 of before are still there, open to everybody, each with its own id and words', () => {
  const each = {}; for (const p of PLAYS) each[p.sport] = (each[p.sport] || 0) + 1;
  all(Object.entries(each).filter(([s, n]) => n < 5 || !Object.values(SPORTS).includes(s)).map(([s, n]) => `${s}: ${n}`)); assert(PLAYS.length >= 130, `${PLAYS.length} plays`);
  assert(PLAYS.every(p => !('tier' in p)), 'a play is marked free or pro');
  for (const k of ['id', 'description']) assert(new Set(PLAYS.map(p => p[k])).size === PLAYS.length, `two plays with the same ${k}`);
  all(PLAYS.filter(p => !/^[a-z0-9_]{6,64}$/.test(p.id) || !p.name || p.description.length < 40 || !COURTS[p.courtId] || !/^(Offense|Defense|Set Piece|Drill)$/.test(p.category)).map(p => p.id));
});

test('a play has one name: in the library, on its page, on the page of its sport, in the list and in every link', () => {
  const wrong = [], text = h => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim(), esc = n => n.replace(/&/g, '&amp;').replace(/'/g, '(?:&#39;|\')').replace(/[().+]/g, '\\$&');
  for (const p of PLAYS) { const page = PLAY_PAGES.find(x => x.id === p.id); if (page.name !== p.name) wrong.push(`${p.id}: "${p.name}", its page "${page.name}"`);
    if (PLAYS.some(o => o !== p && o.sport === p.sport && o.name === p.name)) wrong.push(`${p.id}: its name stands twice`); }
  const files = fs.readdirSync(ROOT, { recursive: true }).map(String).filter(f => f.endsWith('index.html') && !/node_modules|^\.git|^match-day/.test(f));
  // A link whose words are only a name, and the title of a card.
  for (const f of files) { const h = read(f); for (const p of PLAYS) { for (const m of h.matchAll(new RegExp(`<a [^>]*href="${addressOf(PLAY_PAGES.find(x => x.id === p.id))}"[^>]*>([\\s\\S]*?)</a>`, 'g'))) { const t = text(m[1].replace(/<svg[\s\S]*?<\/svg>/g, '')); if (PLAYS.some(o => o.name === t) && t !== p.name) wrong.push(`${f}: "${t}" leads to ${p.id}`); } } }
  const OLD = ['Move Up Together', '6-0 Defence Shift', 'Serve and Move In', 'Poach at the Net', 'Cover 2 Zone', 'Baseline Inbounds Box', '2-3 Zone Shift', 'Bandeja to Keep the Net', 'Stacking on the Serve', 'Build Up from the Goalkeeper', 'Lift and Split to the Sides'];
  for (const f of [...files, 'tactics-library.js', 'courtdraw-app.html', 'llms.txt', 'scripts/ad-pages.mjs']) for (const o of OLD) if (read(f).includes(o)) wrong.push(`${f}: still "${o}"`);
  for (const [sport, play] of [['rugby-union', 'rugby_line_speed'], ['handball', 'handball_60_defence'], ['padel', 'padel_serve_net']]) assert(new RegExp(`"Read the steps: ${esc(PLAYS.find(p => p.id === play).name)}"`).test(read(`${sport}-tactics-board/index.html`)), `${sport}: the name is not in its list`);
  all(wrong);
});
test('the file is the one its data gives', async () => {
  const { build } = await import(pathToFileURL(path.join(ROOT, 'scripts/build-library.mjs')));
  assert(build(read('scripts/library-plays.txt')) === read('tactics-library.js'), 'run node scripts/build-library.mjs');
});

// The oval, or the largest unfilled rectangle of the drawing.
function outline(id) {
  const n = (tag, k) => Number((tag.match(new RegExp(`\\b${k}="([\\d.]+)"`)) || [])[1]);
  const oval = (COURTS[id].match(/<ellipse[^>]*>/) || [])[0];   // Australian rules
  if (oval) { const [cx, cy, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map(k => n(oval, k)); return t => ((t.x - cx) / rx) ** 2 + ((t.y - cy) / ry) ** 2 <= 1; }
  const r = [...COURTS[id].matchAll(/<rect[^>]*>/g)].map(m => m[0]).filter(m => n(m, 'width') < 1000)
    .map(m => ({ x: n(m, 'x'), y: n(m, 'y'), w: n(m, 'width'), h: n(m, 'height') })).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  return t => t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h;
}
// The rules put these behind a line: the ball comes back into play from there,
// the keeper stands on it, or the ball is played after it has bounced.
const OUTSIDE = {
  football_corner_near_post: ['RW'], football_short_corner: ['RW'], basketball_baseline_box: ['SF'], basketball_press_break: ['PF'], basketball_221_press: ['PF'], basketball_sideline_line: ['SF'], football_throw_in: ['RB'], futsal_kick_in: ['AL'], netball_goal_line_throw_in: ['GK'], netball_zone: ['GK'],
  rugby_lineout_off_top: ['2'], fieldhockey_penalty_corner: ['INJ', 'GK', 'D1', 'D2', 'D3'], fieldhockey_pc_defence: ['GK', 'R1', 'R2', 'P1', 'P2'], volleyball_w_receive: ['P1'], volleyball_62_rotation: ['P1'], volleyball_42_rotation: ['P1'],
  beachvolley_serve_receive: ['B1'], beachvolley_short_serve: ['A1'],
};
const BASELINE = /^(tennis|pickleball|beach_tennis|table_tennis)/;
test('every player stands inside the lines, or where the rules put them', () => {
  const wrong = [];
  for (const p of PLAYS) {
    const inside = outline(p.courtId);
    for (const t of p.tokens.map(px)) {
      if (inside(t) || (OUTSIDE[p.id] || []).includes(t.label) || (BASELINE.test(p.courtId) && t.y > 60 && t.y < 540)) continue;
      wrong.push(`${p.id}: ${at(t)}`);
    }
  }
  all(wrong);
});

test('a hurling ball is round, on the board and on the pages', () => {
  for (const f of ['courtdraw-app.html', 'src/ball-svgs.js']) { const s = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'); assert(/\bhurling:'hockey_ball'/.test(s) && !/\bhurling:'rugby'/.test(s), f); }
});
test('no two players stand on top of each other', () => {
  const wrong = [];
  for (const p of PLAYS) { const t = p.tokens.map(px); t.forEach((a, i) => t.slice(i + 1).forEach(b => { if (gap(a, b) < 40 - 1e-6) wrong.push(`${p.id}: ${at(a)} and ${at(b)}, ${gap(a, b).toFixed(0)}`); })); }
  all(wrong);
});

// A pass is solid yellow, a shot solid green, a run dashed in the colour of the team.
const KIND = { 'arrow #fbbf24': 'pass', 'arrow #22c55e': 'shot', 'dashed-arrow #60a5fa': 'run', 'dashed-arrow #ef4444': 'run' };
const kind = o => KIND[`${o.type} ${o.color}`];
test('every arrow is a pass, a shot or a run, and stays on the board', () => {
  const wrong = [];
  for (const p of PLAYS) for (const o of p.objects) if (!kind(o) || !(o.points.length > 1) || o.points.some(([x, y]) => x < 20 || x > 980 || y < 20 || y > 580)) wrong.push(`${p.id}: ${o.type} ${o.color} ${JSON.stringify(o.points)}`);
  all(wrong);
});

test('every arrow starts at a player, or where an earlier run or pass ended', () => {
  const wrong = [];
  for (const p of PLAYS) p.objects.forEach((o, i) => {
    const from = pt(o.points[0]), team = o.color === '#ef4444' ? 'red' : o.color === '#60a5fa' ? 'blue' : null;
    const players = p.tokens.map(px).filter(t => !team || t.team === team), ends = p.objects.slice(0, i).filter(e => kind(e) !== 'shot' || kind(o) === 'pass').map(e => pt(e.points.at(-1)));   // a rebound comes from where the shot ended
    if (![...players, ...ends].some(s => gap(s, from) < 1)) wrong.push(`${p.id}: ${kind(o)} from ${o.points[0]}`);
  });
  all(wrong);
});

test('the pages draw every player and every arrow', () => {
  for (const p of PLAYS) {
    const s = playToSvg(p, { title: p.name });
    assert((s.match(/marker-end/g) || []).length === p.objects.length, `${p.id}: arrows`);
    assert(p.objects.every(o => s.includes(`M${o.points[0].join()} L`)), `${p.id}: a bend is missing`);
  }
});

// ── The plays before these ───────────────────────────────────────────────────
test('the plays of before are hidden by their id, and lead to a new play or to the library', () => {
  const { OLD_PLAYS } = require(path.join(ROOT, 'netlify/functions/_old-plays.js'));
  const ids = Object.keys(OLD_PLAYS), now = new Set(PLAYS.map(p => p.id));
  assert(ids.length === 206, `${ids.length} of the 206`);
  for (const [id, to] of Object.entries(OLD_PLAYS)) assert(to === '' || now.has(to), `${id} leads to ${to}`);
  assert(ids.filter(id => now.has(id)).every(id => OLD_PLAYS[id] === id), 'a play that kept its address goes elsewhere');
  const sport = id => id.split('_')[0].replace('hockey', 'icehockey').replace('iceicehockey', 'icehockey').replace('fieldicehockey', 'fieldhockey');
  for (const [id, to] of Object.entries(OLD_PLAYS)) assert(!to || sport(id) === sport(to), `${id} leads to another sport: ${to}`);
});

// ── The pages ────────────────────────────────────────────────────────────────
const PAGE = Object.fromEntries(Object.entries(SPORTS).map(([page, sport]) => [sport, page]));
const pages = fs.readdirSync(ROOT).filter(d => /-tactics-board$/.test(d));
// Our ads lead to the pages of basketball and football: they name six plays each, and lead on to the list of all.
const { AD } = await import(pathToFileURL(path.join(ROOT, 'scripts/ad-pages.mjs'))), NOT_ON_PAGE = PLAYS.filter(p => AD[p.sport]?.plays && !AD[p.sport].plays[1].includes(p.id)).map(p => p.id);
test('the page of a sport lists its own plays, each with a link that opens it; the others have no such list', () => {
  for (const d of pages) {
    const html = read(`${d}/index.html`).replace(/&#39;/g, "'"), sport = Object.keys(PAGE).find(s => `${PAGE[s]}-tactics-board` === d);
    const opened = [...(html.match(/<section class="sp-section sp-plays">[\s\S]*?<\/section>/) || [''])[0].matchAll(/href="\/app\?play=([^"&]*)(?:&amp;watch=1)?"/g)].map(m => m[1]), want = PLAYS.filter(p => p.sport === sport && !NOT_ON_PAGE.includes(p.id));
    assert([...new Set(opened)].sort().join() === want.map(p => p.id).sort().join(), `${d}: ${opened}`);
    assert(want.every(p => html.includes(`href="${pageOf(p.id) || `/play/${p.id}`}"`) && html.includes(AD[sport]?.short?.[p.id] || p.description)), `${d}: a play without its page or its words`);
    assert(/class="[^"]*sp-plays/.test(html) === !!want.length && !/Load in Board/.test(html), `${d}: the section`);
  }
});

test('every play on the page of its sport has its board, drawn in the page itself', () => {
  const wrong = [];
  for (const sport of new Set(PLAYS.map(p => p.sport))) {
    const file = `${PAGE[sport]}-tactics-board/index.html`, page = read(file);
    const part = page.match(/<section class="sp-section sp-plays">[\s\S]*?<\/section>/)[0];
    const cards = part.split('<div class="play-card">').slice(1), ids = [...page.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    if (cards.length !== PLAYS.filter(p => p.sport === sport && !NOT_ON_PAGE.includes(p.id)).length || cards.some(c => !/<svg [^>]*viewBox="(0 0 1000 600|[\d.]+ -?[\d.]+ [\d.]+ [\d.]+)"[^>]*role="img"/.test(c.split('play-card-name')[0]))) wrong.push(`${file}: a card without a board`);
    if (new Set(ids).size !== ids.length) wrong.push(`${file}: an id twice`);
    for (const [, id] of part.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(id)) wrong.push(`${file}: no ${id}`);
    if (/<script/.test(part)) wrong.push(`${file}: a script`);
  }
  all(wrong);
});

test('the lists on the pages are the ones the data gives', async () => {
  const { files } = await import(pathToFileURL(path.join(ROOT, 'scripts/sync-plays.mjs')));
  for (const [file, text] of await files(ROOT)) assert(read(file) === text, `${file} is not up to date: run node scripts/sync-plays.mjs`);
});

test('the homepage shows plays that are in the library', () => {
  const html = read('index.html'), shown = [...html.matchAll(/class="play" href="([^"]*)"/g)].map(m => PLAY_PAGES.find(p => addressOf(p) === m[1])?.id);
  assert(shown.length === 6 && shown.every(id => PLAYS.some(p => p.id === id)), `${shown}`);
  assert(!/Tiki-Taka|Serve &amp; Volley/.test(html), 'a play that is no longer there');
  const ids = [...html.matchAll(/ id="([^"]*)"/g)].map(m => m[1]), twice = ids.filter((x, i) => ids.indexOf(x) !== i);
  assert(!twice.length, `the same id twice: ${[...new Set(twice)]}`);
});

test('every sentence about the number of plays or of their sports has the number of the data', () => {
  const list = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(f => (/^(node_modules|\.|tests)/.test(f.name) ? [] : f.isDirectory() ? list(path.join(d, f.name)) : [path.join(d, f.name)]));
  const wrong = [];
  // The emails go to customers: their words wait for their own approval.
  // The texts are written from the library itself: no page is left behind when a play comes in.
  let count = 0;
  for (const f of list('.').filter(f => /\.(html|js|mjs|py|txt|json|webmanifest)$/.test(f) && !/send-email\.js$|_play-render|play-page\.js/.test(f))) {
    for (const [m, n] of read(f).matchAll(/(\d+)\+? (?:<[^>]*>)?(?:ready-made |browsable |coaching |play )*(?:plays\b|tactics\b|templates\b)[^.<]{0,30}/g)) if (/\+|ready|brows|template|plays in \d/.test(m)) { count++; if (+n !== PLAYS.length) wrong.push(`${f}: ${m}`); }
    for (const [m, n] of read(f).matchAll(/plays[^.<]{0,20} (?:across|in|covering) (\d+) sports/g)) if (+n !== new Set(PLAYS.map(p => p.sport)).size) wrong.push(`${f}: ${m}`);
  }
  all(wrong); assert(count > 8, `only ${count} sentences found`);
});
test('the number in the texts comes from the library, in one place', async () => {
  const { counted } = await import(pathToFileURL(path.join(ROOT, 'scripts/sync-plays.mjs'))), few = Array.from({ length: 7 }, (_, i) => ({ sport: `s${i % 3}` }));
  assert(counted('The Community Library has 60 ready-made plays in 14 sports. Change all 60 ready-made plays, 38 courts, 60 minutes. 60 plays in 14 sports, free to open. Free keeps 3 plays.', few) === 'The Community Library has 7 ready-made plays in 3 sports. Change all 7 ready-made plays, 38 courts, 60 minutes. 7 plays in 3 sports, free to open. Free keeps 3 plays.');
});

let passed = 0, failed = 0;
for (const { name, fn } of tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()))) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
}
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
