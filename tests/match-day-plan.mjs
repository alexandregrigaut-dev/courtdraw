// Match Day, who plays when: match-day/plan.mjs. The minutes and the changes of
// line are compared with every plan there is, on small teams, by a search that
// knows nothing of how the file works. Then the two examples, and the cases
// that are different: late, early, too few, nearly nobody on the bench.
//
// No browser. Run: node tests/match-day-plan.mjs [part of a test name]

import { fairPlan, changesBetween, possibleChanges, tellApart } from '../match-day/plan.mjs';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const range = k => [...Array(k).keys()];
const spots = text => text.split(' ').map(x => { const [pos, line] = x.split(':'); return { pos, line }; });
const FIVE = spots('PG SG SF PF C'), NINE = spots('LB:D CB:D RB:D CM:M CM:M LW:A ST:A RW:A');
const ELEVEN = spots('LB:D CB:D CB:D RB:D LM:M CM:M RM:M LW:A ST:A RW:A');
const team = (n, special = {}) => range(n).map(p => special[p] || {});
const totals = plan => plan.players.map(p => p.total);
// One line for each player: the position in each block, "GK", or "." for the bench.
const rows = (plan, places) => plan.players.map((_, p) => plan.court.map((row, b) => (plan.goal[b] === p ? 'GK' : row.includes(p) ? places[row.indexOf(p)].pos : '.')).join(' '));
const lineChanges = (plan, places) => plan.players.reduce((sum, _, p) => {
  const lines = plan.court.filter(row => row.includes(p)).map(row => places[row.indexOf(p)].line);
  return sum + lines.filter((l, i) => i && l !== lines[i - 1]).length;
}, 0);
const twice = (plan, players, blocks) => players.reduce((sum, { from = 0, to = blocks, noDouble }, p) => {
  if (!noDouble) return sum;
  const sits = range(blocks).map(b => b >= from && b < to && !plan.court[b].includes(p) && plan.goal[b] !== p);
  return sum + sits.filter((s, b) => b && s && sits[b - 1]).length;
}, 0);

// Whatever the team: everybody in one place, only while he is there, starters
// where the coach has put them, and no empty place while somebody could take it.
function check(plan, { players, blocks, spots: places, start = [], goal = [] }) {
  const there = (p, b) => b >= (players[p].from ?? 0) && b < (players[p].to ?? blocks);
  range(blocks).forEach(b => {
    const on = [...plan.court[b], plan.goal[b]].filter(p => p !== null);
    assert(new Set(on).size === on.length, `block ${b}: somebody is there twice`);
    assert(on.every(p => there(p, b)), `block ${b}: somebody plays who is not there`);
    if (goal.length && there(goal[b], b)) assert(plan.goal[b] === goal[b], `block ${b}: the goalkeeper`);
    const could = players.filter((_, p) => there(p, b) && plan.goal[b] !== p).length;
    assert(plan.missing[b] === Math.max(0, places.length - could), `block ${b}: ${plan.missing[b]} places are empty`);
  });
  start.forEach((p, s) => { if (there(p, 0) && goal[0] !== p) assert(plan.court[0][s] === p, `spot ${s} does not begin with ${p}`); });
  plan.players.forEach((x, p) => {
    same([x.goal, x.field], [plan.goal.filter(k => k === p).length, plan.court.filter(row => row.includes(p)).length], `the blocks of ${p}`);
    assert(x.total === x.goal + x.field, `the total of ${p}`);
  });
}

// Every plan there is: for each block all ways to put players into the lines.
// Kept is only what matters later, so that it takes no longer than it must.
function everyPlan({ players, blocks, spots: places, start = [], goal = [] }) {
  const n = players.length, names = [...new Set(places.map(s => s.line))], stays = goal.length && goal.every(g => g === goal[0]) ? goal[0] : null;
  const there = (p, b) => b >= (players[p].from ?? 0) && b < (players[p].to ?? blocks);
  const target = Array(n).fill(0);
  let seen = new Map([[JSON.stringify([Array(n).fill(0), Array(n).fill(-1), Array(n).fill(0)]), [0, 0]]]);
  const less = (a, b) => a[0] - b[0] || a[1] - b[1];
  for (let b = 0; b < blocks; b++) {
    const sharing = range(n).filter(p => there(p, b) && p !== stays), field = sharing.filter(p => goal[b] !== p);
    const places_ = places.length + (goal.length && stays === null ? 1 : 0);
    sharing.forEach(p => { target[p] += Math.min(1, places_ / sharing.length); });
    const ways = [];
    (function put(s, row) {
      if (s === names.length) { ways.push(row); return; }
      const need = places.filter(x => x.line === names[s]).length;
      (function pick(i, k, r) {
        if (k === need) return put(s + 1, r);
        for (let j = i; j < field.length; j++) if (r[field[j]] === -1) { const next = [...r]; next[field[j]] = s; pick(j + 1, k + 1, next); }
      })(0, 0, row);
    })(0, Array(n).fill(-1));
    const next = new Map();
    for (const [key, value] of seen) {
      const [done, last, rest] = JSON.parse(key);
      for (const way of ways) {
        if (b === 0 && start.length && !start.every((p, s) => way[p] === names.indexOf(places[s].line))) continue;
        const d = [...done], l = [...last], r = [...rest], v = [...value];
        for (const p of sharing) {
          const plays = way[p] >= 0 || goal[b] === p;
          if (plays) d[p]++;
          if (way[p] >= 0) { if (l[p] >= 0 && l[p] !== way[p]) v[1]++; l[p] = way[p]; }
          if (players[p].noDouble) { if (!plays && r[p]) v[0]++; r[p] = plays ? 0 : 1; }
        }
        for (const p of range(n)) if (!there(p, b)) r[p] = 0;
        const k = JSON.stringify([d, l, r]);
        if (!next.has(k) || less(v, next.get(k)) < 0) next.set(k, v);
      }
    }
    seen = next;
  }
  let best = null;
  for (const [key, value] of seen) {
    const off = JSON.parse(key)[0].map((d, p) => (p === stays ? 0 : d - target[p]));
    const x = { unfair: off.reduce((a, o) => a + o * o, 0), far: Math.max(...off.map(Math.abs)), value };
    if (!best) best = { ...x };
    else {
      best.far = Math.min(best.far, x.far);
      if (x.unfair < best.unfair - 1e-9 || (x.unfair < best.unfair + 1e-9 && less(value, best.value) < 0)) Object.assign(best, { unfair: x.unfair, value });
    }
  }
  return { ...best, target };
}

let seed = 7;
const random = k => { seed = (seed * 48271) % 2147483647; return seed % k; };
const CASES = Number(process.env.CASES) || 500;

test(`${CASES} small teams: no plan is fairer, and with the same minutes none has fewer changes of line`, () => {
  let compared = 0, late = 0, tight = 0;
  while (compared < CASES) {
    const n = 3 + random(4), blocks = 2 + random(n < 6 ? 4 : 3), k = 1 + random(Math.min(4, n - 1)), keepers = random(4);
    const places = range(k).map(i => ({ pos: `P${i}`, line: random(3) ? (i % 2 ? 'A' : 'D') : 'D' }));
    const players = range(n).map(() => {
      const from = random(4) ? 0 : random(blocks);
      return { from, to: random(4) ? blocks : from + 1 + random(blocks - from), noDouble: random(6) === 0 };
    });
    let goal = [];
    if (keepers < 2 && k < n - 1) {
      const half = Math.ceil(blocks / 2), other = keepers ? 0 : 1;
      players[0] = {}; players[1] = { ...players[1], from: 0, to: blocks };
      goal = range(blocks).map(b => (b < half ? 0 : other));
    }
    const enough = range(blocks).every(b => players.filter((p, i) => goal[b] !== i && b >= (p.from ?? 0) && b < (p.to ?? blocks)).length >= k);
    if (!enough) continue;
    const start = random(2) ? players.map((p, i) => [p, i]).filter(([p, i]) => !p.from && goal[0] !== i).map(x => x[1]).slice(0, k) : [];
    const input = { players, blocks, spots: places, start: start.length === k ? start : [], goal }, plan = fairPlan(input), best = everyPlan(input), say = JSON.stringify(input);
    check(plan, input);
    const off = plan.players.map((x, p) => {
      if (x.target === null) return 0;
      assert(Math.abs(x.target - best.target[p]) < 1e-9, `the target of ${p}: ${x.target}, not ${best.target[p]}. ${say}`);
      return x.total - x.target;
    });
    const unfair = off.reduce((a, o) => a + o * o, 0), far = Math.max(...off.map(Math.abs));
    assert(Math.abs(unfair - best.unfair) < 1e-9, `a fairer plan exists: ${best.unfair}, not ${unfair}. ${say}`);
    assert(far < best.far + 1e-9, `somebody is ${far} from his target, ${best.far} is possible. ${say}`);
    same([twice(plan, players, blocks), lineChanges(plan, places)], best.value, `sitting twice, and changes of line. ${say}`);
    compared++; if (players.some(p => p.from || (p.to ?? blocks) < blocks)) late++; if (best.value[1]) tight++;
  }
  assert(late > CASES / 4 && tight > CASES / 50, `only ${late} teams with late or early players, ${tight} that need a change of line`);
});

// ── The two examples ─────────────────────────────────────────────────────────
const TEN = { players: team(10), blocks: 8, spots: FIVE, start: [0, 1, 2, 3, 4] };
const TWELVE = { players: team(12), blocks: 6, spots: NINE, start: [1, 2, 3, 4, 5, 6, 7, 8], goal: Array(6).fill(0) };

test('basketball, 10 players, 4 x 10, one change in a quarter: 20 minutes each, three change at a time', () => {
  const plan = fairPlan(TEN); check(plan, TEN);
  same(rows(plan, FIVE), ['PG PG . . PG PG . .', 'SG SG . . SG SG . .', 'SF . . SF SF . . SF', 'PF . . PF PF . . PF', 'C . C . C . C .',
    '. . PG PG . . PG PG', '. . SG SG . . SG SG', '. SF SF . . SF SF .', '. PF PF . . PF PF .', '. C . C . C . C'], 'the plan');
  same(totals(plan).map(t => t * 5), Array(10).fill(20), 'minutes');
  same(plan.changes[0], { in: [7, 8, 9], out: [2, 3, 4] }, 'the first change');
});

test('football 9v9, 12 players, 2 x 30, a change every 10 minutes: four play 50, seven play 40, and all keep their line', () => {
  const plan = fairPlan(TWELVE); check(plan, TWELVE);
  same(rows(plan, NINE), ['GK GK GK GK GK GK', 'LB . CB . CB CB', 'CB CB . CB . RB', 'RB RB RB RB RB .', 'CM CM . CM CM .', 'CM . CM CM . CM', 'LW . ST . ST ST', 'ST ST . ST . RW', 'RW RW RW RW RW .',
    '. LB LB LB LB LB', '. CM CM . CM CM', '. LW LW LW LW LW'], 'the plan');
  same(totals(plan).slice(1).map(t => t * 10).sort(), [40, 40, 40, 40, 40, 40, 40, 50, 50, 50, 50], 'minutes');
  same([plan.players[0], lineChanges(plan, NINE)], [{ goal: 6, field: 0, total: 6, target: null }, 0], 'the goalkeeper apart, and changes of line');
  same(plan.changes.map(c => c.in.length), [3, 3, 3, 3, 3], 'players at a time');
  const often = fairPlan({ ...TWELVE, blocks: 12, goal: Array(12).fill(0) });
  same(totals(often).slice(1).map(t => t * 5).sort(), [40, 40, 40, 45, 45, 45, 45, 45, 45, 45, 45], 'a change every 5 minutes');
});

test('a goalkeeper who changes at half-time: goal minutes are apart and count in the total', () => {
  const input = { ...TWELVE, goal: [0, 0, 0, 11, 11, 11] }, plan = fairPlan(input); check(plan, input);
  assert(plan.players[0].goal === 3 && plan.players[11].goal === 3, 'three blocks in goal each');
  same([...new Set(totals(plan))].sort(), [4, 5], 'everybody plays 40 or 50 minutes'); same(lineChanges(plan, NINE), 0, 'changes of line');
  const swap = changesBetween([1, 2], [1, 3], 3, 2); same(swap, { in: [], out: [] }, 'two players who change places with the goal');
});

// ── Not everybody is there ───────────────────────────────────────────────────
test('late: a fair share of the time he is there, and nobody has to make up for him', () => {
  const input = { ...TEN, players: team(10, { 9: { from: 4 } }) }, plan = fairPlan(input); check(plan, input);
  same([plan.players[9].target, plan.players[9].total], [2, 2], 'at half-time: 10 of the last 20 minutes');
  same(totals(plan).slice(0, 9).sort(), [4, 4, 4, 4, 4, 4, 4, 5, 5], 'the others');
  assert(plan.court.slice(4).filter(row => row.includes(9)).length === 2, 'he plays before he is there');
});

test('early: the same for a player who leaves at half-time, also when he starts', () => {
  const input = { ...TEN, players: team(10, { 0: { to: 4 } }) }, plan = fairPlan(input); check(plan, input);
  same([plan.players[0].target, plan.players[0].total], [2, 2], 'his blocks');
  same(totals(plan).slice(1).sort(), [4, 4, 4, 4, 4, 4, 4, 5, 5], 'the others');
});

test('too few players: all of them play, and the plan says how many places are empty', () => {
  const four = { players: team(4), blocks: 4, spots: FIVE, start: [0, 1, 2, 3] }, plan = fairPlan(four); check(plan, four);
  same([totals(plan), plan.missing, plan.changes.map(c => c.in.length)], [[4, 4, 4, 4], [1, 1, 1, 1], [0, 0, 0]], 'four for basketball');
  const later = { players: team(6, { 4: { from: 2 }, 5: { from: 3 } }), blocks: 4, spots: FIVE }, grows = fairPlan(later); check(grows, later);
  same(grows.missing, [1, 1, 0, 0], 'the others come later');
  const nobody = fairPlan({ players: [], blocks: 2, spots: FIVE }); same([nobody.players, nobody.missing], [[], [5, 5]], 'nobody');
  const gone = { ...TWELVE, players: team(12, { 0: { to: 3 } }) }, noKeeper = fairPlan(gone); check(noKeeper, gone); same(noKeeper.goal, [0, 0, 0, null, null, null], 'the goalkeeper has left');
});

test('exactly enough players: nobody changes. One on the bench: nobody sits twice', () => {
  const five = { players: team(5), blocks: 8, spots: FIVE, start: [4, 3, 2, 1, 0] }, all = fairPlan(five); check(all, five);
  same([all.court[7], totals(all)], [[4, 3, 2, 1, 0], [8, 8, 8, 8, 8]], 'five');
  const six = { players: team(6), blocks: 8, spots: FIVE, start: [0, 1, 2, 3, 4] }, plan = fairPlan(six); check(plan, six);
  same(totals(plan).sort(), [6, 6, 7, 7, 7, 7], 'six');
  assert(plan.court.slice(1).every((row, b) => range(6).every(p => row.includes(p) || plan.court[b].includes(p))), 'somebody sits twice in a row');
});

test('a player who must not sit twice in a row', () => {
  const free = fairPlan(TEN), who = range(10).find(p => twice(free, team(10, { [p]: { noDouble: true } }), 8));
  assert(who !== undefined, 'without the wish, somebody does');
  const input = { ...TEN, players: team(10, { [who]: { noDouble: true } }) }, plan = fairPlan(input); check(plan, input);
  same([twice(plan, input.players, 8), totals(plan)], [0, Array(10).fill(4)], 'with it');
});

test('real teams, everybody there: never more than one block apart, and the same team gets the same plan', () => {
  for (const [places, goal, sizes] of [[FIVE, 0, [7, 9, 12, 15]], [NINE, 1, [10, 13, 16]], [ELEVEN, 1, [13, 16, 18]]]) for (const n of sizes) for (const blocks of [4, 6, 8]) {
    const input = { players: team(n), blocks, spots: places, start: range(places.length).map(i => i + goal), goal: goal ? Array(blocks).fill(0) : [] }, plan = fairPlan(input); check(plan, input);
    const t = totals(plan).slice(goal); assert(Math.max(...t) - Math.min(...t) <= 1, `${n} players, ${blocks} blocks: ${t}`);
    if (blocks === 6) same(fairPlan(input), plan, 'the second time');
  }
});

// ── Around it ────────────────────────────────────────────────────────────────
// About 0.2 s where it was written, and more than 3 s before the work was limited.
// The limit is a count of steps; the clock here is only an alarm.
test('the largest teams, 16 blocks, late and early players: quick, fair, and the same plan again', () => {
  const D = 'DDDMMAAA', E = 'DDDDMMMMAA';
  for (const [n, lines] of [[14, D], [18, D], [24, D], [24, E]]) {
    const input = { blocks: 16, goal: Array(16).fill(0), spots: [...lines].map((line, i) => ({ line, pos: `${line}${i % 3}` })), start: [...lines].map((_, i) => i + 1),
      players: Array.from({ length: n }, (_, p) => ({ from: p > n - 4 ? 2 + p % 5 : 0, to: p > 1 && p < 5 ? 11 + p : 16, noDouble: p % 4 === 1 })) };
    const times = [], plans = [0, 1].map(() => { const t = performance.now(), plan = fairPlan(input); times.push(performance.now() - t); return plan; });
    assert(Math.min(...times) < 1500, `${n} players, ${lines.length} places: ${Math.round(Math.min(...times))} ms`); same(plans[0], plans[1], 'the second time');
    plans[0].players.forEach((x, p) => assert(p === 0 || Math.abs(x.total - x.target) <= 1.5, `${n} players: player ${p} has ${x.total}, not ${x.target}`));
  }
});

test('names that appear twice are two players, and can be told apart', () => {
  same(tellApart(['Leo', 'Mia', 'Leo', '7', 'Leo', '7']), ['Leo', 'Mia', 'Leo (2)', '7', 'Leo (3)', '7 (2)'], 'names');
  same(tellApart(['Leo', 'Leo', 'Leo (2)']), ['Leo', 'Leo (3)', 'Leo (2)'], 'a name that is taken');
  const plan = fairPlan({ ...TEN, players: team(10).map(() => ({ name: 'Leo' })) }); same(totals(plan), Array(10).fill(4), 'ten times Leo');
});

test('only changes that give whole or half minutes, of two minutes or more, and not too many for the sheet', () => {
  same([[4, 10], [2, 30], [2, 45], [4, 8], [2, 25], [3, 20], [1, 7]].map(([k, m]) => possibleChanges(k, m)),
    [[0, 1, 3], [0, 1, 2, 3, 4, 5], [0, 1, 2, 4, 5], [0, 1, 3], [0, 1, 4], [0, 1, 3, 4], [0, 1]], 'changes in a period');
});

const only = process.argv[2];
let bad = 0, ran = 0;
for (const t of tests.filter(t => !only || t.name.includes(only))) {
  ran++;
  try { await t.fn(); console.log(`  ✓ ${t.name}`); } catch (e) { bad++; console.log(`  ✗ ${t.name}\n      ${e.message}`); }
}
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
