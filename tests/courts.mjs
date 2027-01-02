// Every court, line-up and formation against the rules of its sport.
//
// The drawings live in courtdraw-app.html; src/court-svgs.js and the boards on
// the homepage are copies that scripts/sync-courts.mjs and sync-plays.mjs make. The board is
// 1000 x 600, and a position is a share of that.
//
// Run: node tests/courts.mjs [part of a test name]

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const all = (problems) => assert(!problems.length, `${problems.length}: ${problems.join(' | ')}`);

const app = read('courtdraw-app.html');
const from = app.indexOf('const COURTS = ['), COURTS = vm.runInNewContext(app.slice(from, app.indexOf('\n];', from) + 3).replace('const COURTS =', 'C =') + '; C', { C: null });
const svg = id => COURTS.find(c => c.id === id).svg();
// A module that is imported by its text, so that no package.json is needed.
const { SPORT_TOKENS, FORMATIONS, getDefaultTokens, getFormations } = await import('data:text/javascript;base64,' + Buffer.from(read('src/sports-config.js')).toString('base64'));

// Every line-up and every formation, in board units.
const px = t => ({ team: t.team, label: t.label, x: t.pct[0] * 1000, y: t.pct[1] * 600 });
const BOARDS = [];
for (const { id } of COURTS) {
  if (id === 'whiteboard') continue;
  BOARDS.push({ id, name: `${id}, line-up`, start: true, tokens: getDefaultTokens(id).map(px) });
  for (const f of getFormations(id) || []) BOARDS.push({ id, name: `${id}, ${f.name}`, tokens: f.tokens.map(px) });
}
const players = b => b.tokens.filter(t => t.team !== 'ball');
const at = t => `${t.team} ${t.label} (${Math.round(t.x)},${Math.round(t.y)})`;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// The playing area: the largest unfilled rectangle or ellipse of the drawing.
function outline(id) {
  const s = svg(id), n = (tag, k) => Number((tag.match(new RegExp(`\\b${k}="([\\d.]+)"`)) || [])[1]);
  const el = s.match(/<ellipse[^>]*fill="none"[^>]*>/);
  if (el) return { inside: (t) => ((t.x - n(el[0], 'cx')) / n(el[0], 'rx')) ** 2 + ((t.y - n(el[0], 'cy')) / n(el[0], 'ry')) ** 2 <= 1 };
  const r = [...s.matchAll(/<rect[^>]*>/g)].map(m => m[0]).filter(m => n(m, 'width') < 1000 && n(m, 'x') !== undefined)
    .map(m => ({ x: n(m, 'x'), y: n(m, 'y'), w: n(m, 'width'), h: n(m, 'height') })).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  return { ...r, inside: t => t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h };
}

test('every player stands inside the lines', () => {
  const wrong = [];
  for (const b of BOARDS) {
    if (b.id === 'table_tennis') continue;   // they stand behind the table
    const o = outline(b.id);
    for (const t of players(b)) if (t.label !== 'P' && !o.inside(t)) wrong.push(`${b.name}: ${at(t)}`);   // P: the penalised player beside the rink
  }
  all(wrong);
});

// Players of one team on the court.
const TEAM = { tennis_singles: 1, tennis_doubles: 2, padel: 2, pickleball: 2, badminton_singles: 1, badminton_doubles: 2, squash: 1, table_tennis: 1, racquetball: 1, beach_tennis: 2,
  handball: 7, futsal: 5, futsal_mini: 5, basketball_full: 5, basketball_half: 5, volleyball: 6, floorball: 6, korfball: 8, netball: 7, football_full: 11,
  rugby_union: 15, rugby_league: 13, field_hockey: 11, gaelic_football: 15, hurling: 15, american_football: 11, australian_rules: 18, ice_hockey: 6, roller_hockey: 5,
  beach_volleyball: 2, beach_handball: 4, beach_soccer: 5, padbol: 2, indoor_hockey: 6, lacrosse: 10, water_polo: 7, fistball: 5 };
test('every team has the number of players of its sport', () => {
  const wrong = [];
  for (const b of BOARDS) {
    const [blue, red] = ['blue', 'red'].map(k => b.tokens.filter(t => t.team === k).length);
    // Half a pitch shows an attack against a goal: ten without their keeper
    // against the keeper and the back four, or the eight nearest of each.
    const want = b.id === 'football_half' ? (b.start ? [8, 8] : [10, 5]) : [TEAM[b.id], TEAM[b.id]];
    if (blue !== want[0] || red !== want[1]) wrong.push(`${b.name}: ${blue} and ${red}, not ${want.join(' and ')}`);
  }
  all(wrong);
});

test('no two players stand on top of each other', () => {
  const wrong = [];
  for (const b of BOARDS) { const p = players(b); p.forEach((a, i) => p.slice(i + 1).forEach(c => { if (gap(a, c) < 40 - 1e-6) wrong.push(`${b.name}: ${at(a)} and ${at(c)}, ${gap(a, c).toFixed(0)}`); })); }
  all(wrong);
});

// L and R from the player's own eyes. Blue attacks to the right, so its left is
// the upper side of the board; red comes the other way. On half a court blue
// attacks to the left.
const PAIRS = [['LB', 'RB'], ['LM', 'RM'], ['LW', 'RW'], ['LWB', 'RWB'], ['LD', 'RD'], ['LF', 'RF'], ['LT', 'RT'], ['LG', 'RG'], ['AL', 'AR'], ['FL', 'FR'], ['L1', 'R1'], ['L2', 'R2'],
  ['BL', 'BR'], ['1', '3'], ['4', '5'], ['6', '7'], ['11', '14'], ['5', '2'], ['4', '3']];
const NUMBERS = { rugby_union: ['1', '4', '6', '11'], rugby_league: ['5', '4'] };
test('left is left and right is right, for both teams', () => {
  const wrong = [];
  for (const b of BOARDS) for (const team of ['blue', 'red']) for (const [l, r] of PAIRS) {
    if (/^\d/.test(l) && !(NUMBERS[b.id] || []).includes(l)) continue;
    if (b.id === 'rugby_league' && l === '4' && r === '5') continue;
    if (b.id === 'rugby_union' && (l === '5' || (l === '4' && r === '3'))) continue;
    if (b.id === 'american_football' && l === 'LB') continue;   // linebacker and running back
    const L = b.tokens.filter(t => t.team === team && t.label === l), R = b.tokens.filter(t => t.team === team && t.label === r);
    if (!L.length || !R.length) continue;
    const up = (team === 'blue') !== (b.id === 'football_half');
    if (!(up ? Math.max(...L.map(t => t.y)) < Math.min(...R.map(t => t.y)) : Math.min(...L.map(t => t.y)) > Math.max(...R.map(t => t.y)))) wrong.push(`${b.name}: ${team} ${l} and ${r}`);
  }
  all(wrong);
});

test('netball: only the two Centres in the centre third at the start', () => {
  const b = BOARDS.find(b => b.id === 'netball' && b.start);
  assert(b.tokens.filter(t => t.team !== 'ball' && t.x > 357 && t.x < 643).map(t => t.label).join() === 'C,C', b.tokens.filter(t => t.x > 357 && t.x < 643).map(at).join());
});

test('volleyball: a setter in position 1, its opposite in 4, and the front row at the net', () => {
  for (const f of getFormations('volleyball')) {
    const p = f.tokens.map(px).filter(t => t.team === 'blue'), front = p.filter(t => t.x > 357);
    if (/^(5-1|6-2)$/.test(f.name)) {
      const one = p.find(t => t.x < 357 && t.y > 400), four = p.find(t => t.x > 357 && t.y < 200);
      assert(one.label === 'S', `${f.name}: ${one.label} in 1`); assert(four.label === (f.name === '5-1' ? 'OPP' : 'S'), `${f.name}: ${four.label} in 4`);
    }
    if (f.name !== 'Receive (W)') assert(front.length === 3, `${f.name}: ${front.length} at the net`);
  }
  const start = getDefaultTokens('volleyball').map(px).filter(t => t.team === 'blue' && t.x > 357).map(t => t.label).sort().join();
  assert(start === 'P2,P3,P4', `line-up: ${start}`);
});

test('basketball, half court: every attacker has a defender nearer the basket', () => {
  for (const b of BOARDS.filter(b => b.id === 'basketball_half')) {
    const hoop = { x: 324, y: 300 }, D = b.tokens.filter(t => t.team === 'red');
    b.tokens.filter(t => t.team === 'blue').forEach((a, i) => {
      if (/Zone|1-3-1/.test(b.name)) return assert(D.some(d => gap(d, hoop) < gap(a, hoop) + 40), `${b.name}: ${at(a)}`);
      const d = D[i];   // the same place in the list is the player's own defender
      assert(gap(d, hoop) < gap(a, hoop) && gap(a, d) + gap(d, hoop) < gap(a, hoop) * 1.12, `${b.name}: ${at(d)} is not between ${at(a)} and the basket`);
    });
  }
});

test('football, half pitch: strikers nearest the goal, defenders furthest from it', () => {
  for (const b of BOARDS.filter(b => b.id === 'football_half')) {
    const blue = b.tokens.filter(t => t.team === 'blue'), line = re => blue.filter(t => re.test(t.label)).map(t => t.x);
    const st = line(/^(ST|LW|RW)$/), mid = line(/^(CM|LM|RM|DM|AM)$/), def = line(/^(CB|LB|RB|LWB|RWB)$/).concat();
    assert(Math.max(...st) < Math.min(...mid), `${b.name}: a striker behind the midfield`);
    const backs = line(/^(CB|LB|RB)$/); assert(Math.max(...mid) < Math.min(...(backs.length ? backs : def)), `${b.name}: a midfielder behind the defence`);
  }
});

test('American football: eleven at the line of scrimmage with the snap at 500', () => {
  for (const b of BOARDS.filter(b => b.id === 'american_football')) {
    const T = l => b.tokens.find(t => t.team === 'blue' && t.label === l), row = ['LT', 'LG', 'C', 'RG', 'RT'].map(T);
    row.slice(1).forEach((t, i) => assert(Math.abs(t.y - row[i].y - 44) < 1, `${b.name}: ${at(row[i])} ${at(t)}`));
    assert(b.tokens.filter(t => t.team === 'blue').every(t => t.x < 500) && b.tokens.filter(t => t.team === 'red').every(t => t.x > 500), `${b.name}: a player on the wrong side of 500`);
    const on = b.tokens.filter(t => t.team === 'blue' && t.x > 460).length; assert(on >= 7, `${b.name}: ${on} on the line`);
  }
});

test('the ball starts where the game does', () => {
  const near = (id, x, y) => { const t = getDefaultTokens(id).map(px).find(t => t.team === 'ball'); assert(Math.hypot(t.x - x, t.y - y) < 30, `${id}: ${at(t)}`); return t; };
  near('american_football', 500, 300);
  near('basketball_half', 640, 318);   // beside the point guard
  const c = getDefaultTokens('netball').map(px).find(t => t.team === 'blue' && t.label === 'C'), ball = getDefaultTokens('netball').map(px).find(t => t.team === 'ball');
  assert(gap(c, ball) > 15 && gap(c, ball) < 45, `netball: the ball is ${gap(c, ball).toFixed(0)} from the Centre`);
});

// ── The lines ────────────────────────────────────────────────────────────────
const lines = id => [...svg(id).matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g)].map(m => m.slice(1).map(Number));
const upright = id => lines(id).filter(l => l[0] === l[2] && Math.abs(l[3] - l[1]) > 100).map(l => l[0]);
test('padel: service lines 6.95 m from the net, and nothing where the kitchen of pickleball is', () => {
  assert(upright('padel').filter(x => x !== 500).sort().join() === '201,799', upright('padel').join());
  assert(lines('padel').some(l => l.join() === '192,300,808,300') || (lines('padel').some(l => l.join() === '192,300,500,300')), 'no centre service line');
});
test('basketball: the three-point line is 6.75 m from the basket, straight along the sides', () => {
  for (const [id, hoopX] of [['basketball_full', 118], ['basketball_half', 324]]) {
    const s = svg(id), m = s.match(/<path d="M(\d+),98 H(\d+) A207,207 0 0,1 \d+,502 H\d+"([^>]*)>/);
    assert(m, `${id}: no such line`); assert(!/dasharray/.test(m[3]), `${id}: dashed`);
    assert(Math.abs(Math.hypot(m[2] - hoopX, 98 - 300) - 207) < 1, `${id}: ${Math.hypot(m[2] - hoopX, 98 - 300)}`);
    assert(s.includes(`<circle cx="${hoopX}" cy="300"`), `${id}: the basket is not at ${hoopX}`);
  }
});
test('squash: a floor plan, front wall on the left, short line and two service boxes', () => {
  const s = svg('squash');
  assert(upright('squash').includes(546) && lines('squash').some(l => l.join() === '546,300,865,300'), JSON.stringify(lines('squash')));
  assert(/x="546" y="60" width="120" height="120"/.test(s) && /x="546" y="420" width="120" height="120"/.test(s), 'service boxes');
  assert(/FRONT WALL/.test(s) && !/OUT LINE|SERVICE LINE|TIN</.test(s), 'labels of the front wall seen from the court');
});
test('the other lines the rules give', () => {
  const has = (id, re, what) => assert(re.test(svg(id)), `${id}: ${what}`), not = (id, re, what) => assert(!re.test(svg(id)), `${id}: still ${what}`);
  has('netball', /<circle cx="500" cy="300" r="13"/, 'centre circle');
  const six = /M70,139 A129,129 0 0,1 199,268 L199,332 A129,129 0 0,1 70,461/;
  has('handball', six, '6 m line'); has('futsal', six, 'penalty area'); has('futsal', /<circle cx="500" cy="300" r="64.5"/, 'a centre circle of 3 m, with 21.5 to the metre'); assert(read('courtdraw-app.html').includes('<circle cx="500" cy="300" r="64.5"') && !/r="43"/.test(read('courtdraw-app.html')), 'futsal in the app: the centre circle'); not('futsal', /<line x1="(199|801)"/, 'upright lines');
  has('handball', /M150,85 A199,199 0 0,1 269,268 L269,332 A199,199 0 0,1 150,515/, '9 m line'); has('handball', /M850,85 A199,199 0 0,0 731,268 L731,332 A199,199 0 0,0 850,515/, '9 m line, right');
  not('lacrosse', /<rect x="70" y="292"/, 'a goal on the end line'); assert(['344', '656'].every(x => upright('lacrosse').includes(+x)) && !upright('lacrosse').includes(310), `lacrosse: ${upright('lacrosse')}`);
  has('australian_rules', /<rect x="370" y="170" width="260" height="260"/, 'centre square');
  has('australian_rules', /width="46" height="34"/, 'goal square'); not('australian_rules', /rx="215"/, 'an inner ellipse');
  assert(upright('racquetball').includes(500) && !/x1="500"[^>]*dasharray/.test(svg('racquetball')), 'racquetball: short line'); not('racquetball', /SERVICE BOX/, 'a service box'); has('racquetball', /SERVICE ZONE/, 'service zone');
  has('floorball', /<rect x="131" y="246" width="86" height="108"/, 'goal area'); has('floorball', /<rect x="783" y="246" width="86" height="108"/, 'goal area, right'); not('floorball', /A97,97/, 'arcs');
});
// 145 m are 790 units, so a metre is 5.45. Official Guide Part 2, Rule 1.
test('Gaelic football and hurling: the lines, rectangles and arcs of the rule book', () => {
  const M = 790 / 145, near = (a, b) => Math.abs(a - b) <= 1.5;
  for (const [id, far, not] of [['gaelic_football', 45, 65], ['hurling', 65, 45]]) {
    const s = svg(id), full = lines(id).filter(l => l[0] === l[2] && l[1] === 60 && l[3] === 540).map(l => l[0]);
    for (const m of [13, 20, far]) for (const x of [105 + m * M, 895 - m * M]) assert(full.some(v => near(v, x)), `${id}: no line at ${m} m (${x.toFixed(0)}), only ${full}`);
    for (const x of [105 + not * M, 895 - not * M]) assert(!full.some(v => near(v, x)), `${id}: the ${not} m line is for the other game`);
    assert(full.length === 6, `${id}: ${full.length} lines over the whole width`);
    const boxes = [...s.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="none"/g)].map(m => m.slice(1).map(Number)).filter(r => r[2] < 200);
    for (const [deep, wide] of [[13, 19], [4.5, 14]]) assert(boxes.filter(r => near(r[2], deep * M) && near(r[3], wide * M) && near(r[1] + r[3] / 2, 300) && (near(r[0], 105) || near(r[0] + r[2], 895))).length === 2, `${id}: no rectangle of ${wide} x ${deep} m at both ends, only ${JSON.stringify(boxes)}`);
    // The small arc: 13 m around the middle of the 20 m line, outside it.
    assert(/M214,229 A71,71 0 0,1 214,371/.test(s) && /M786,229 A71,71 0 0,0 786,371/.test(s), `${id}: the arc at the 20 m line`);
  }
  // Only in football: 40 m around the middle of the goal line, outside the 20 m line, and the penalty from 11 m.
  for (const re of [/M214,111 A218,218 0 0,1 214,489/, /M786,111 A218,218 0 0,0 786,489/, /<circle cx="165" cy="300" r="3"/, /<circle cx="835" cy="300" r="3"/]) { assert(re.test(svg('gaelic_football')), `football: ${re}`); assert(!re.test(svg('hurling')), `hurling has ${re}`); }
  assert(near(Math.hypot(214 - 105, 300 - 111), 40 * M), 'the 40 m arc does not start on the 20 m line');
  // The middle: 10 m, in football with dashes of 5 m to both sides.
  for (const id of ['gaelic_football', 'hurling']) assert(lines(id).some(l => l.join() === '500,273,500,327'), `${id}: the middle line`);
  assert(/x1="500" y1="245" x2="500" y2="60"[^>]*dasharray="27 27"/.test(svg('gaelic_football')) && !/dasharray/.test(svg('hurling')), 'the dashes of the middle line');
});
// Goal line to goal line 25 m: a metre is 28.8 units.
test('water polo: 2 m red, 6 m yellow, the penalty from 5 m, and the goals outside the field', () => {
  const s = svg('water_polo'), line = (x, colour) => new RegExp(`<line x1="${x}" y1="85" x2="${x}" y2="515" stroke="${colour}"`).test(s);
  for (const x of [198, 802]) assert(line(x, '#ef4444'), `no red line at ${x}`); for (const x of [313, 687]) assert(line(x, '#facc15'), `no yellow line at ${x}`);
  assert(upright('water_polo').sort((a, b) => a - b).join() === '198,313,500,687,802', upright('water_polo').join());
  for (const x of [284, 716]) assert(lines('water_polo').filter(l => l[0] === x && l[2] === x).length === 2, `no mark for the penalty at ${x}`);
  const goals = [...s.matchAll(/<rect x="(\d+)" y="257" width="(\d+)" height="86"/g)].map(m => [+m[1], +m[1] + +m[2]]);
  assert(JSON.stringify(goals) === '[[118,140],[860,882]]', `the goals: ${JSON.stringify(goals)}`);
  assert(['2 m', '5 m', '6 m'].every(w => s.split(`>${w}</text>`).length === 3), 'the words at both ends');
});
// The pitch is 720 x 380 units. With 20 to a metre that is 36 x 19 m, inside the 25 to 50 m and 16 to 35 m of the rules.
test('5-a-side: the area is 6 m and the circle 3 m, the penalty mark is 6 m from the goal, and only the keeper starts in the area', () => {
  const s = svg('futsal_mini'); assert(/<rect x="140" y="110" width="720" height="380"/.test(s), 'the pitch has another size');
  assert(/M140,180 A120,120 0 0,1 140,420/.test(s) && /M860,180 A120,120 0 0,0 860,420/.test(s) && /<circle cx="500" cy="300" r="60"/.test(s), 'area and circle');
  for (const x of [260, 740]) assert(s.includes(`<circle cx="${x}" cy="300" r="3"`), `no mark at ${x}`);
  for (const t of getDefaultTokens('futsal_mini').map(px).filter(t => t.team !== 'ball' && t.label !== 'GK')) for (const x of [140, 860]) assert(Math.hypot(t.x - x, t.y - 300) > 120, `in the area: ${at(t)}`);
});
test('beach volleyball: nothing but the net in the middle', () => assert(!/<circle/.test(svg('beach_volleyball')), 'two dots at the net'));
// Groups B and C of the 95 plays. One metre in board units, lengthwise, stands in front of each.
const has = (id, ...tags) => tags.forEach(t => assert(svg(id).includes(t), `${id}: no ${t}`));
const rects = id => [...svg(id).matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(m => m.slice(1).map(Number).join());
const isAt = (id, ...xs) => assert(upright(id).sort((a, b) => a - b).join() === xs.join(), `${id}: upright lines at ${upright(id).sort((a, b) => a - b).join()}`);
test('korfball (21.5): the posts at one sixth of the length, the penalty spot 2.5 m in front with its circle of 2.5 m, nobody on top of a post', () => {
  for (const x of [213, 787]) has('korfball', `<circle cx="${x}" cy="300" r="18"`); for (const x of [267, 733]) has('korfball', `<circle cx="${x}" cy="300" r="4"`, `<circle cx="${x}" cy="300" r="54" fill="none"`);
  isAt('korfball', 500); assert(lines('korfball').length === 1, 'a line no rule knows');
  const b = BOARDS.find(b => b.id === 'korfball'); for (const t of players(b)) for (const x of [213, 787]) assert(gap(t, { x, y: 300 }) >= 38, `${at(t)} on the post`);
  for (const [team, label, left] of [['blue', 'D', true], ['blue', 'A', false], ['red', 'A', true], ['red', 'D', false]]) assert(b.tokens.filter(t => t.team === team && t.label[0] === label && (t.x < 500) === left).length === 4, `${team} ${label}`);
});
test('Australian rules (5.2): the arc is 50 m from the middle of the goal line, behind posts, circles of 3 and 10 m, no line across the ground', () => {
  const s = svg('australian_rules'); assert(!lines('australian_rules').some(l => Math.hypot(l[0] - l[2], l[1] - l[3]) > 60), 'a line across the ground');
  for (const [x, arc] of [[70, /M([\d.]+),([\d.]+) A260,260 0 0,1 ([\d.]+),([\d.]+)/], [930, /M([\d.]+),([\d.]+) A260,260 0 0,0 ([\d.]+),([\d.]+)/]]) {
    const m = s.match(arc).slice(1).map(Number); for (const [a, b] of [[m[0], m[1]], [m[2], m[3]]]) { assert(Math.abs(Math.hypot(a - x, b - 300) - 260) < 2, `the arc at ${a},${b}`); assert(Math.abs(((a - 500) / 430) ** 2 + ((b - 300) / 240) ** 2 - 1) < .02, `it does not end at the boundary: ${a},${b}`); }
  }
  has('australian_rules', '<circle cx="500" cy="300" r="26"', '<circle cx="500" cy="300" r="8"', '<line x1="500" y1="274" x2="500" y2="326"');
  for (const y of [250, 283, 317, 350]) assert(lines('australian_rules').filter(l => l[1] === y && l[3] === y).length === 2, `no posts at ${y}`);
});
test('floorball (21.5): a spot and no circle in the middle, the small area of the goalkeeper, six dots', () => {
  assert(!/r="45"/.test(svg('floorball')), 'a centre circle'); has('floorball', '<circle cx="500" cy="300" r="4"');
  for (const r of ['145,273,22,54', '833,273,22,54', '131,246,86,108', '783,246,86,108']) assert(rects('floorball').includes(r), `no area ${r}`);
  for (const x of [145, 500, 855]) for (const y of [117, 483]) has('floorball', `<circle cx="${x}" cy="${y}" r="4"`);
});
test('rugby league (7.4): a line every ten metres, none of them broken, and the posts', () => {
  isAt('rugby_league', 130, 204, 278, 352, 426, 500, 574, 648, 722, 796, 870); assert(!/dasharray/.test(svg('rugby_league')), 'a broken line');
  has('rugby_league', '<line x1="130" y1="282" x2="130" y2="318" stroke="white" stroke-width="8"', '<line x1="870" y1="282" x2="870" y2="318" stroke="white" stroke-width="8"');
});
test('indoor hockey (21.5): the penalty spot is 7 m from the goal', () => has('indoor_hockey', '<circle cx="220.5" cy="300" r="4"', '<circle cx="779.5" cy="300" r="4"'));
test('roller hockey is rink hockey (21.5): goal line 3 m from the barrier, area 9 x 5.4 m, spots at 5.4 and 7.4 m, a ball', () => {
  const s = svg('roller_hockey'); assert(!/#ef4444/.test(s), 'a red line, that is inline hockey'); has('roller_hockey', '<circle cx="500" cy="300" r="64.5"');
  for (const r of ['134.5,203.25,116,193.5', '749.5,203.25,116,193.5', '114.5,281.75,20,36.5', '865.5,281.75,20,36.5']) assert(rects('roller_hockey').includes(r), `no ${r}`);
  for (const x of [250.5, 293.5, 706.5, 749.5]) has('roller_hockey', `<circle cx="${x}" cy="300" r="4"`);
  assert(/roller_hockey:'hockey_ball'/.test(app), 'a puck');
  for (const t of players(BOARDS.find(b => b.id === 'roller_hockey'))) assert(t.x > 134 && t.x < 866, `${at(t)} behind the goal`);
});
test('beach soccer (20.6): the area ends at a straight line 9 m from the goal, no circle, goals outside the field', () => {
  isAt('beach_soccer', 315, 500, 685); assert(!/<path|r="63"/.test(svg('beach_soccer')), 'an arc or a circle');
  has('beach_soccer', '<circle cx="315" cy="300" r="4"', '<circle cx="685" cy="300" r="4"'); for (const r of ['99,254,31,92', '870,254,31,92']) assert(rects('beach_soccer').includes(r), `no goal ${r}`);
});
test('beach handball (24): a straight line 6 m from the goal, and only the goalkeeper behind it', () => {
  isAt('beach_handball', 320, 500, 680); assert(!/<path/.test(svg('beach_handball')), 'an arc');
  for (const t of players(BOARDS.find(b => b.id === 'beach_handball'))) assert((t.x < 320 || t.x > 680) === (t.label === 'GK') && (t.label === 'GK' || (t.x >= 340 && t.x <= 660)), at(t));
});
test('padbol (86): service lines 3.25 m from the net, divided on the side of the net, and the red zone of 1 m', () => {
  isAt('padbol', 220.5, 500, 779.5); assert(!/<circle/.test(svg('padbol')), 'a circle'); assert(rects('padbol').includes('414,85,172,430'), 'no red zone');
  const mid = lines('padbol').filter(l => l[1] === 300 && l[3] === 300).map(l => l.join()); assert(mid.join(' ') === '220.5,300,500,300 500,300,779.5,300', mid.join(' '));
});
test('racquetball (21.5): front wall on the left, service boxes of 18 inches, drive serve lines at 3 feet', () => {
  isAt('racquetball', 70, 393, 500, 608); has('racquetball', '<line x1="70" y1="74" x2="70" y2="526" stroke="#ef4444" stroke-width="8"');
  const flat = lines('racquetball').filter(l => l[1] === l[3]).map(l => l.join()).sort(); assert(flat.join(' ') === '393,108,500,108 393,142,500,142 393,458,500,458 393,492,500,492', flat.join(' '));
});
test('fistball (17.2): the service lines are 3 m from the middle', () => isAt('fistball', 448.5, 500, 551.5));
test('beach tennis (53.75): the zone of 3 m is marked beside the court, and nothing but the net inside', () => {
  isAt('beach_tennis', 500); assert(!/<circle/.test(svg('beach_tennis')), 'two dots at the net');
  for (const x of [339, 661]) for (const y of [71, 515]) has('beach_tennis', `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 14}"`);
});
test('one tone of sand on all beach courts, dark enough for the blue, the green and the yellow lines', () => {
  const light = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [.2126, .7152, .0722][i], 0);
  for (const id of ['beach_tennis', 'beach_volleyball', 'beach_soccer', 'beach_handball']) { const [around, sand] = [...svg(id).matchAll(/fill="(#[0-9a-f]{6})"/g)].map(m => m[1]); assert(around === '#644b26' && sand === '#a1824a', `${id}: ${around}, ${sand}`); }
  for (const c of ['#60a5fa', '#22c55e', '#fbbf24', '#ffffff']) assert((light(c) + .05) / (light('#a1824a') + .05) > 1.4, `${c} is too close to the sand`);
});
test('futsal 4-0: a goalkeeper, and four in one line, 10 to 12 metres from their own goal line', () => {
  const four = getFormations('futsal').find(f => f.id === '4-0').tokens.filter(t => t.team === 'blue'), x = four.slice(1).map(t => (t.pct[0] * 1000 - 70) / 21.5), y = four.slice(1).map(t => (t.pct[1] * 600 - 85) / 21.5);
  assert(four.length === 5 && four[0].label === 'GK' && new Set(x).size === 1 && x[0] >= 10 && x[0] <= 12, x.join()); assert(y.every((v, i) => !i || v - y[i - 1] > 4) && y[0] > 2 && y[3] < 18 && Math.abs(y[0] + y[3] - 20) < 0.1, y.join());
});
test('American football: a line every five yards, the 50 in the middle, numbers both ways', () => {
  const x = [...new Set(upright('american_football').map(Math.round))].sort((a, b) => a - b);
  assert(x.length === 21 && x[0] === 142 && x[10] === 500 && x[20] === 858, x.join());
  x.slice(1).forEach((v, i) => assert(Math.abs(v - x[i] - 35.8) < 1, `${x[i]} to ${v}`));
  const n = [...svg('american_football').matchAll(/<text [^>]*>(\d0)<\/text>/g)].map(m => m[1]);
  assert(n.slice(0, 9).join(' ') === '10 20 30 40 50 40 30 20 10', n.join(' '));
  for (const y of [236, 364]) assert(svg('american_football').includes(`y1="${y}"`), `no hash marks at ${y}`);
});

// ── The copies ───────────────────────────────────────────────────────────────
test('every copy of a court is the drawing of the app', async () => {
  const { files } = await import(pathToFileURL(path.join(ROOT, 'scripts/sync-courts.mjs')));
  for (const [file, text] of files(ROOT)) assert(read(file) === text, `${file} is not up to date: run node scripts/sync-courts.mjs`);
});
test('no drawing has program code in it, on any page', () => {
  const lib = createRequire(import.meta.url)(path.join(ROOT, 'src/court-svgs.js'));
  assert(COURTS.length === 39 && COURTS.every(c => lib[c.id]), 'a court is missing');
  for (const [id, s] of Object.entries(lib)) if (typeof s === 'string') { const code = s.match(/.{0,20}(\$\{|`|\\).{0,20}/); assert(!code, `${id}: ${code}`); }
});
let passed = 0, failed = 0;
for (const { name, fn } of tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()))) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
}
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
