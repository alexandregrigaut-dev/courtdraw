// The short way for the plays of a week: scripts/new-plays.mjs reads the document the
// play texts are written in and writes them into the two data files.
//
// Run: node tests/new-plays.mjs [part of a test name]

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ballBeside, cutOf, NUMBERS, plain, read, slugOf, write } from '../scripts/new-plays.mjs';
import { relatedOf } from '../scripts/play-pages.mjs';

const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`);
const fails = (fn, re) => { let m = 'nothing'; try { fn(); } catch (e) { m = e.message; } assert(re.test(m), `it said: ${m}`); };
const file = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), NOW = { library: file('scripts/library-plays.txt'), data: file('scripts/play-pages-data.js') };
// The data file as the scripts read it, from its text.
const dataOf = text => { const m = { exports: {} }; new Function('module', 'exports', 'require', text)(m, m.exports, require); return m.exports; };

const FORM = `Plays for 14 January
Somebody, 3 January. What stands here is for people.
1. Far Wing and Back Again
2. Kind: Offense
3. Free: no, moves with Pro
4. List text: One wing passes across the rink, and the other one shoots at once; use it when red looks at the ball.
5. Page title: Floorball Attack: Across the Rink
6. Google text: A floorball attack across the rink in two steps: who passes, who moves to the far post and when the shot comes in the right moment.
7. Heading: Floorball Attack: Across and In
8. When to use it: Use it when red looks only at the ball.
9. Who is who: RW has the ball, LW is on the other side. Red 1 stands still here.
10. Players and places (in brackets: the point in the drawing)
Blue RW: wing, 10 m from the board (290, 140)
Blue LW: the other wing (262, 432)
Red 1: in the middle (278, 300)
11. Movements
Step 1 (all at the same time)
Pass: RW plays it across, behind red 1. (290, 140 > 250, 420)
Run: LW comes to meet it. (262, 432 > 250, 420)
Step 2
Shot: LW's first touch goes to the far post. (250, 420 > 145, 290)
12. Coaching points
LW keeps the blade on the floor.
RW looks away before the pass.
LW starts late.
13. Mistakes
The pass is slow. Better: Play it hard and flat.
LW waits. Better: Move when RW looks up.
14. Easier: Play it without red 1.
Harder: Red 1 may move.
15. Rule: Nothing special (Rule 101).
For the builder: the plays as lines of library-plays.txt (the id is missing)
Floorball | floorball | Far Wing and Back Again | Offense | One wing passes across the rink, and the other one shoots at once; use it when red looks at the ball. | b:RW:290,140; b:LW:262,432; r:1:278,300 | pass:b:290,140>250,420; run:b:262,432>250,420; shot:b:250,420>145,290
`;
const LINE = 'floorball_far_wing_and_back_again | Floorball | floorball | Far Wing and Back Again | Offense | One wing passes across the rink, and the other one shoots at once; use it when red looks at the ball. | b:RW:290,140; b:LW:262,432; r:1:278,300 | pass:b:290,140>250,420; run:b:262,432>250,420; shot:b:250,420>145,290';
const DAY = '2099-01-01';   // a day that has no plays

test('a play of the document becomes its line and its page, with the day it is new', () => {
  const out = write(NOW, read(FORM), DAY), added = out.library.split('\n').filter(l => !NOW.library.split('\n').includes(l)); same(added, [LINE], 'the line');
  const { PLAY_PAGES, FREE_MOVES } = dataOf(out.data), p = PLAY_PAGES.at(-1), before = dataOf(NOW.data); same(PLAY_PAGES.length, before.PLAY_PAGES.length + 1, 'pages'); same(FREE_MOVES, before.FREE_MOVES, 'the free ones');
  same([p.id, p.sport, p.slug, p.name, p.since], ['floorball_far_wing_and_back_again', 'floorball', 'far-wing-and-back-again', 'Far Wing and Back Again', DAY], 'the head');
  same([p.title, p.h1, p.when], ['Floorball Attack: Across the Rink | CourtDraw', 'Floorball Attack: Across and In', 'Use it when red looks only at the ball.'], 'the words');
  same(p.beats, [{ steps: [{ do: [0], say: 'RW plays it across, behind red 1.' }, { do: [1], say: 'LW comes to meet it.' }] }, { steps: [{ do: [2], say: "LW's first touch goes to the far post." }] }], 'the steps');
  same(p.mistakes, [{ wrong: 'The pass is slow.', fix: 'Play it hard and flat.' }, { wrong: 'LW waits.', fix: 'Move when RW looks up.' }], 'the mistakes');
  same([p.points.length, p.easier, p.harder], [3, 'Play it without red 1.', 'Red 1 may move.'], 'the rest'); assert(p.related.length === 3 && p.related.every(r => r.startsWith('floorball_') && r !== p.id), p.related.join());
  assert(PLAY_PAGES.slice(0, -1).every((x, i) => JSON.stringify(x) === JSON.stringify(before.PLAY_PAGES[i])), 'an older play has changed');
});
test('the document comes as the docs give it, as Markdown or as plain text, and is the same', () => {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), lines = FORM.trim().split('\n'), cut = lines.findIndex(l => l.startsWith('Floorball | '));
  const xml = `<doc node='a' rev='2'>${lines.slice(0, cut).map((l, i) => `<paragraph id='p${i}'><text bold='true'>${esc(l)}</text></paragraph>`).join('')}<codeBlock id='c'><![CDATA[${lines[cut]}]]></codeBlock></doc>`;
  const want = read(FORM); same(read(plain(JSON.stringify({ data: { xml } }))), want, 'the docs'); same(read(plain(`a note for the reader\n${JSON.stringify({ data: { xml } })}`)), want, 'the docs with a note before it');
  same(read(plain(lines.map(l => (/^\d+\. /.test(l) ? `**${l.replace('.', '\\.')}**` : /^(Blue|Red|Pass|Run|Shot)/.test(l) ? `- ${l.replace('>', '\\>')}` : l)).join('\n\n'))), want, 'Markdown');
});
test('the sport and the court can stand under the name of the play', () => {
  const t = FORM.replace('\n2. Kind', '\nSport: Floorball. Court: floorball\n2. Kind'), bare = s => s.slice(0, s.indexOf('For the builder: the plays as lines')), same1 = x => JSON.stringify(x.map(({ name, sport, court, kind, players }) => ({ name, sport, court, kind, players })));
  assert(same1(read(bare(t))) === same1(read(FORM)), 'without the line of the library'); assert(same1(read(t)) === same1(read(FORM)), 'with both');
  assert(same1(read(t.replace('the plays as lines', 'these five plays as lines'))) === same1(read(FORM)), 'the heading of the lines in other words');
  assert(same1(read(bare(t.replace('Court: floorball', 'Court: floorball, attack to the goal at x = 145.')))) === same1(read(FORM)), 'with a word for people after it');
  fails(() => read(t.replace('Court: floorball', 'Court: ice_hockey')), /Far Wing and Back Again: .*ice_hockey/);
  fails(() => read(t.replace('Sport: Floorball. Court: floorball', 'Sport: Floorball')), /Far Wing and Back Again: .*Sport: Floorball/);
});
test('the builder can move a point, name the address and choose the picture, in the same document', () => {
  const t = FORM.replace('15. Rule:', '16. For the builder: address far-wing; show 60-540; ball 22,-22; soon 2; move 250,420 > 252,410\n15. Rule:'), out = write(NOW, read(t), DAY), p = dataOf(out.data).PLAY_PAGES.at(-1);
  same([p.slug, p.id, p.show, p.beside, p.beats[1].soon], ['far-wing', 'floorball_far_wing', [60, 540], [22, -22], true], 'the choices');
  assert(out.library.includes('| pass:b:290,140>252,410; run:b:262,432>252,410; shot:b:252,410>145,290') && !/250,420/.test(out.library.split('\n').find(l => l.startsWith('floorball_far_wing'))), 'the point has not moved everywhere');
  fails(() => read(FORM.replace('15. Rule:', '16. For the builder: colour red\n15. Rule:')), /Far Wing and Back Again: .*colour/);
  fails(() => read(FORM.replace('15. Rule:', '16. For the builder: move 1,2 > 3,4\n15. Rule:')), /Far Wing and Back Again: .*1,2/);
});
test('a play and the one it answers link to each other, first of all', () => {
  const t = FORM.replace('15. Rule:', '16. For the builder: pair 2-1-2-zone-defence\n15. Rule:'), out = write(NOW, read(t), DAY), { PLAY_PAGES } = dataOf(out.data), p = PLAY_PAGES.at(-1), other = PLAY_PAGES.find(x => x.sport === 'floorball' && x.slug === '2-1-2-zone-defence');
  same([p.pair, relatedOf(p, PLAY_PAGES)[0], relatedOf(other, PLAY_PAGES)[0]], [other.id, other.id, p.id], 'the links');
  for (const x of [p, other]) { const r = relatedOf(x, PLAY_PAGES); assert(r.length === 3 && new Set(r).size === 3 && !r.includes(x.id), `${x.id}: ${r}`); }
  const before = dataOf(NOW.data).PLAY_PAGES; for (const x of before) if (x.id !== other.id) same(relatedOf(x, PLAY_PAGES), relatedOf(x, before), `${x.id}: a new pair changes only its own two`);
  same(write(out, read(t), DAY).data, out.data, 'written again');
  fails(() => write(NOW, read(t.replace('pair 2-1-2-zone-defence', 'pair 9-9-9')), DAY), /Far Wing and Back Again: .*9-9-9/);
});
test('the same day can be written again, and what is no longer in the document goes away', () => {
  const once = write(NOW, read(FORM), DAY), twice = write(once, read(FORM), DAY); same([twice.library === once.library, twice.data === once.data, twice.gone.length], [true, true, 0], 'twice');
  const other = write(once, read(FORM.replaceAll('Far Wing and Back Again', 'Across the Rink')), DAY); assert(!/far_wing/.test(other.library + other.data) && /floorball_across_rink/.test(other.data), 'the old name is still there'); same(other.gone.map(p => p.id), ['floorball_far_wing_and_back_again'], 'gone');
  const next = write(once, read(FORM.replaceAll('Far Wing and Back Again', 'Across the Rink')), '2099-01-08'); assert(/far_wing/.test(next.library) && dataOf(next.data).PLAY_PAGES.length === dataOf(NOW.data).PLAY_PAGES.length + 2, 'the plays of the week before are gone');
});
test('what is wrong in the document is said with the name of the play, and nothing is written', () => {
  const wrong = (from, to, re) => fails(() => { assert(FORM.includes(from), from); write(NOW, read(FORM.replace(from, to)), DAY); }, new RegExp(`Far Wing and Back Again: .*${re}`, 's'));
  wrong('3. Free: no, moves with Pro', '3. Free: yes', 'two free');
  wrong('7. Heading: Floorball Attack: Across and In\n', '', 'Heading');
  wrong('Run: LW comes to meet it. (262, 432 > 250, 420)', 'Run: LW comes to meet it. (200, 200 > 250, 420)', 'nobody stands at 200,200');
  wrong('shot:b:250,420>145,290', 'shot:b:250,420>145,299', 'line');
  wrong('2. Kind: Offense', '2. Kind: Attack', 'Attack');
  wrong('Better: Move when', 'Instead: Move when', 'Better');
  wrong('Pass: RW plays it across, behind red 1. (290, 140 > 250, 420)', 'Pass: RW plays it across, behind red 1.', 'RW plays it across');
  fails(() => write(NOW, read(FORM.replaceAll('| Floorball |', '').replace('Floorball | floorball |', 'Quidditch | floorball |')), DAY), /Quidditch/);
  fails(() => write(NOW, read(FORM.replace('Floorball | floorball |', 'Floorball | moon |')), DAY), /moon/);
  const have = dataOf(NOW.data).PLAY_PAGES.find(p => p.sport === 'floorball').name; fails(() => write(NOW, read(FORM.replaceAll('Far Wing and Back Again', have)), DAY), /already/);
  fails(() => write(NOW, read(FORM), 'Thursday'), /2027-01-14/); fails(() => read('Nothing here'), /no play/);
});
test('the address has the words of the name, without the small ones, and what belongs together stays so', () => {
  for (const [name, slug] of [['Hit-In to the Far Point', 'hit-in-far-point'], ['5-on-4: The Box', '5-on-4-box'], ['Cut-Back from the Back-Line', 'cut-back-back-line'], ["Keeper's Long Ball", 'keepers-long-ball'], ['Give and Go', 'give-and-go']]) same(slugOf(name), slug, name);
});
test('on its way the ball keeps clear of an opponent who stands still, where another place beside the player can do it', () => {
  const play = { tokens: [{ team: 'blue', pct: [0.2, 0.5] }, { team: 'blue', pct: [0.6, 0.5] }, { team: 'red', pct: [0.4, 340 / 600] }] }, moves = { ball: [200, 300], beats: [{ run: [], ball: [[200, 300], [600, 300]], held: [1, 1] }] };
  const [, y] = ballBeside(play, moves); assert(340 - (300 + y) > 40, `it passes ${340 - 300 - y} beside red`);
});
test('where the players are drawn larger it keeps clear by as much more, and no opponent on the way counts more than room at rest', () => {
  const off = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]); };
  for (const size of [1, 1.35]) for (const [dx, dy] of [[0, 62], [0, -62], [0, 50], [0, -50]]) {
    const red = [400 + dx, 300 + dy], play = { tokens: [{ team: 'blue', pct: [0.2, 0.5] }, { team: 'blue', pct: [0.6, 0.5] }, { team: 'red', pct: [red[0] / 1000, red[1] / 600] }, { team: 'blue', pct: [0.25, 0.5 + Math.sign(-dy) * 0.07] }] }, moves = { ball: [200, 300], beats: [{ run: [], ball: [[200, 300], [600, 300]], held: [1, 1] }] };
    const [x, y] = (ballBeside(play, moves, size) || [22, 22]).map(v => v * size), d = off(red, [200 + x, 300 + y], [600 + x, 300 + y]); assert(d >= 33 * size, `size ${size}, red at ${red}: ${d.toFixed(0)}, at ${[x, y]}`);
  }
});
test('a shot may go to the goalkeeper and a ball over the net to its receiver, and a narrow place is found too', () => {
  const at = (team, label, x, y) => ({ team, label, pct: [x / 1000, y / 600] });
  const shot = { tokens: [at('blue', 'S', 300, 300), at('red', 'GK', 600, 300), at('red', '4', 340, 360)] };   // the keeper rules out nothing, red 4 does
  const [x, y] = ballBeside(shot, { ball: [300, 300], beats: [{ run: [], ball: [[300, 300], [600, 300]], held: [1, 0] }] }) || [22, 22]; assert(y < 0 && Math.hypot(300 + x - 340, 300 + y - 360) > 44, `shot: ${x},${y}`);
  const over = { tokens: [at('blue', 'A', 300, 300), at('red', 'B', 700, 300)] }; same(ballBeside(over, { ball: [300, 300], beats: [{ run: [], ball: [[300, 300], [700, 300]], held: [1, 1] }] }), null, 'to the receiver');
  // Between two who stand close to the line of the pass only a small place is left.
  const close = { tokens: [at('blue', 'A', 200, 300), at('blue', 'B', 600, 300), at('red', '1', 400, 356), at('red', '2', 400, 268)] }, m = { ball: [200, 300], beats: [{ run: [], ball: [[200, 300], [600, 300]], held: [1, 1] }] }, [, dy] = ballBeside(close, m); assert(356 - 300 - dy >= 34 && 300 + dy - 268 >= 34, `between the two: ${dy}`);
});
test('the picture is cut closer only where the labels would be too small, and two who stand too close are named', () => {
  const at = (team, label, x, y) => ({ team, label, pct: [x / 1000, y / 600] }), play = (...tokens) => ({ courtId: 'rugby_union', tokens, objects: [{ type: 'arrow', color: '#fbbf24', points: [tokens[0].pct, tokens.at(-1).pct].map(([x, y]) => [x * 1000, y * 600]) }] }), beats = [{ steps: [{ do: [0] }] }];
  const far = [at('blue', '10', 300, 300), at('blue', '12', 300, 400), at('red', '15', 700, 300)]; same(cutOf(play(...far), { beats }).show, null, 'large players: the whole field');
  const two = cutOf(play(...far, at('red', '8', 352, 300)), { beats }); assert(two.show && two.show[0] >= 200 && two.show[1] <= 800 && !two.small, JSON.stringify(two));
  const wide = cutOf(play(at('blue', '10', 80, 300), at('red', '8', 124, 300), at('red', '15', 920, 300)), { beats }); assert(wide.small && /blue 10 and red 8 .*44/.test(wide.small), JSON.stringify(wide));
  const shot = play(at('blue', '10', 80, 300), at('red', 'GK', 900, 300)); shot.objects = [{ type: 'arrow', color: '#22c55e', points: [[80, 300], [920, 300]] }]; assert(/the shot ends 20 from red GK, \d\d is enough/.test(cutOf(shot, { beats }).small), cutOf(shot, { beats }).small);
  same(cutOf(play(...far.slice(0, 2), at('red', '8', 352, 300)), { beats }).show, [40, 500], 'the half where it happens');
});
test('the ball stays inside the picture', () => {
  for (const [x, y] of [[960, 300], [40, 300], [500, 570], [500, 30], [965, 570], [500, 563.5], [500, 556]]) { const play = { tokens: [{ team: 'blue', pct: [x / 1000, y / 600] }] }, [dx, dy] = ballBeside(play, { ball: [x, y], beats: [] }, 1, [0, 0, 1000, 600]) || [22, 22]; assert(x + dx >= 15 && x + dx <= 985 && y + dy >= 15 && y + dy <= 585, `${x},${y}: the ball is at ${x + dx},${y + dy}`); }
});
test('the ball is never more than a third under its own player, however narrow it is', () => {
  const at = (team, label, x, y) => ({ team, label, pct: [x / 1000, y / 600] });
  for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, ring = [0, 1, 2, 3, 4, 5].map(i => at('red', String(i), 300 + 59 * Math.cos(a + i * Math.PI / 3), 300 + 59 * Math.sin(a + i * Math.PI / 3))), [x, y] = ballBeside({ tokens: [at('blue', 'A', 300, 300), ...ring] }, { ball: [300, 300], beats: [] }) || [22, 22]; assert(Math.hypot(x, y) > 27, `turned ${k}: ${x},${y}, ${Math.hypot(x, y).toFixed(1)} from its player`); }
});
test('the labels can be read in the watch window of a small phone too, or the two who stand too close are named', () => {
  const at = (team, label, x, y) => ({ team, label, pct: [x / 1000, y / 600] }), play = (...tokens) => ({ courtId: 'rugby_union', tokens, objects: [{ type: 'arrow', color: '#fbbf24', points: [tokens[0].pct, tokens.at(-1).pct].map(([x, y]) => [x * 1000, y * 600]) }] }), beats = [{ steps: [{ do: [0] }] }];
  // The window of a phone 375 wide has 350 for the height of the court, the page has 385.
  const field = play(at('blue', '10', 80, 300), at('red', '8', 146, 300), at('red', '15', 920, 300)), a = cutOf(field, { beats }); assert(!a.small, JSON.stringify(a)); const near = play(at('blue', '10', 80, 300), at('red', '8', 142, 300), at('red', '15', 920, 300)), full = [{ steps: [{ do: [0], say: 'x'.repeat(117) }] }]; same(cutOf(near, { beats }).small, '', '62 apart, few words'); assert(/step 1 has 120 letters, \d+ fit/.test(cutOf(near, { beats: full }).small), cutOf(near, { beats: full }).small);
});
test('a step with too many letters is named, with how many fit, and a long name too', () => {
  // The window keeps room for the longest step: what the words take, the court loses.
  const at = (team, label, x, y) => ({ team, label, pct: [x / 1000, y / 600] }), play = (...tokens) => ({ courtId: 'rugby_union', tokens, objects: [{ type: 'arrow', color: '#fbbf24', points: [tokens[0].pct, tokens.at(-1).pct].map(([x, y]) => [x * 1000, y * 600]) }] }), beats = [{ steps: [{ do: [0] }] }];
  const wide = play(at('blue', '10', 80, 300), at('red', '8', 200, 300), at('red', '15', 920, 300)), steps = (...n) => n.map(l => ({ steps: [{ do: [0], say: 'x'.repeat(l - 3) }] })), say = (n, name = 'Short Name') => cutOf(wide, { beats: steps(...n), name }).small;
  same(say([40, 60]), '', 'short steps'); const m = say([40, 330]).match(/step 2 has 330 letters, (\d+) fit/); assert(m && +m[1] >= 100 && +m[1] <= 200, say([40, 330])); same(say([40, +m[1]]), '', 'as many as it says');
  const two = say([40, +m[1]], 'A Name That Needs Two Lines There'); assert(/the name has 33 letters, 24 fit on one line/.test(two), two);
  const half = play(at('blue', '10', 80, 300), at('red', '8', 200, 300), at('red', '15', 460, 300)); same(cutOf(half, { beats: steps(250), name: 'Short Name' }).small, '', 'half a court has room for more words');
  const near = play(at('blue', '10', 80, 300), at('red', '8', 141, 300), at('red', '15', 920, 300)), both = cutOf(near, { beats: steps(40, 125), name: 'Short Name' }).small; assert(/step 2 has 125 letters, \d+ fit.*or 6\d apart is enough: blue 10 and red 8 61/.test(both), both);
});
test('the sitemap says when a play is new, and the scripts have the number of the plays', async () => {
  const map = file('sitemap.xml'), { PLAY_PAGES, UPDATED, addressOf } = dataOf(NOW.data), day = PLAY_PAGES.map(p => p.since || UPDATED).sort().at(-1), on = at => map.match(new RegExp(`<loc>https://courtdraw.app${at}</loc>\\s*<lastmod>([^<]*)`))[1];
  for (const p of PLAY_PAGES) same(on(addressOf(p)), p.since || UPDATED, p.id); same(on('/plays/'), day, '/plays/');
  for (const f of NUMBERS) assert(file(f).includes(`${PLAY_PAGES.length} ready-made plays in `), f);
});
test('the ball lies where it covers nobody', () => {
  const play = { tokens: [{ team: 'blue', pct: [0.3, 0.5] }, { team: 'red', pct: [0.33, 0.55] }] }, moves = { ball: [300, 300], beats: [] };
  const [x, y] = ballBeside(play, moves); assert(Math.hypot(300 + x - 330, 300 + y - 330) > 40, `${x},${y}`); same(ballBeside({ tokens: play.tokens.slice(0, 1) }, moves), null, 'alone: the usual place');
});
test('a play that is already in the library can be told in the form, and comes back the same', () => {
  const { PLAY_PAGES, SPORTS } = dataOf(NOW.data), lines = Object.fromEntries(NOW.library.trim().split('\n').map(l => [l.split(' | ')[0], l.split(' | ')])); let n = 0;
  for (const p of PLAY_PAGES.slice(-60)) {
    const [, sport, court, name, kind, words, players, arrows] = lines[p.id], A = arrows.split('; ').map(a => a.split(':')); if (p.beats.some(b => b.steps.some(s => s.do.length > 1 || typeof s.do[0] !== 'number')) || p.beats.flatMap(b => b.steps.map(s => s.do[0])).some((d, i) => d !== i)) continue;
    const spaced = s => s.replace(/,/g, ', ').replace(/>/g, ' > ');
    const t = `1. ${name}\n2. Kind: ${kind}\n3. Free: no\n4. List text: ${words}\n5. Page title: ${p.title.replace(' | CourtDraw', '')}\n6. Google text: ${p.description}\n7. Heading: ${p.h1}\n8. When to use it: ${p.when}\n9. Who is who: ${p.key}\n10. Players and places\n${players.split('; ').map(x => x.split(':')).map(([a, b, c]) => `${a === 'b' ? 'Blue' : 'Red'} ${b}: here (${spaced(c)})`).join('\n')}\n11. Movements\n${p.beats.map((b, i) => `Step ${i + 1}\n${b.steps.map(s => `${A[s.do[0]][0].replace(/^./, c => c.toUpperCase())}: ${s.say} (${spaced(A[s.do[0]][2])})`).join('\n')}`).join('\n')}\n12. Coaching points\n${p.points.join('\n')}\n13. Mistakes\n${p.mistakes.map(m => `${m.wrong} Better: ${m.fix}`).join('\n')}\n14. Easier: ${p.easier}\nHarder: ${p.harder}\n15. Rule: -\n16. For the builder: address ${p.slug}\nFor the builder: lines\n${[sport, court, name, kind, words, players, arrows].join(' | ')}\n`;
    const without = { library: NOW.library.replace(lines[p.id].join(' | ') + '\n', ''), data: NOW.data.replace(new RegExp(`\n  \\{\n    id: '${p.id}',[\\s\\S]*?\n  \\},`), '') }, made = dataOf(write(without, read(t), DAY).data).PLAY_PAGES.at(-1), line = write(without, read(t), DAY).library.split('\n').find(l => l.startsWith(made.id + ' '));
    same(line.split(' | ').slice(1), lines[p.id].slice(1), p.id); for (const k of ['sport', 'slug', 'name', 'title', 'description', 'h1', 'when', 'key', 'points', 'mistakes', 'easier', 'harder']) same(made[k], p[k], `${p.id} ${k}`);
    same(made.beats.map(b => b.steps), p.beats.map(b => b.steps), `${p.id} steps`); assert(SPORTS[made.sport], made.sport); n++;
  }
  assert(n > 25, `only ${n} plays compared`);
});

let passed = 0, failed = 0;
for (const { name, fn } of tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()))) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; } catch (e) { console.log(`  ✗ ${name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
}
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
