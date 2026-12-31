// Match Day: sports where whole lines change on the go, every minute or so. There
// is no plan by the clock: it says who is in which line. Lines of three forwards
// and pairs of two defenders take turns, each on its own: line 1, 2, 3, 1, ... with
// pair 1, 2, 1, ... No page in here, and names only as they come.
//
//   s.units  { count, share, own }   only there when a team plays by lines
//     count  [lines, pairs] when the coach has chosen, or null: as many as fit
//     share  other lines in each period, so that the ice time is equal
//     own    [{ period, order }]  periods the coach has changed: all skaters
//
// The skaters stand in one order, and the seats too: pair 1, line 1, then line 2,
// pair 2, line 3, pair 3, ... So two players change places by changing in the order.
import { linesOf, spotsOf } from './teams.mjs';

const MOST_LINES = 4;
const upTo = k => Array.from({ length: k }, (_, i) => i), nameKey = list => [...list].sort().join('\n');

// How many lines and pairs: everybody is in one, and few places are empty.
export function suggested(skaters) {
  return skaters <= 5 ? [1, 1] : skaters === 6 ? [2, 1] : skaters <= 10 ? [2, 2] : skaters <= 13 ? [3, 2] : skaters <= 15 ? [3, 3] : skaters <= 18 ? [4, 3] : [4, 4];
}
// Each line has two of its own at least, and each pair one; a single line or pair
// is full, because nobody else could take a turn in it. Three of five on the
// ice are forwards, so the nearest number to that; or null when it does not work.
export function forwardsIn(skaters, [lines, pairs]) {
  if (skaters < 5) return lines === 1 && pairs === 1 ? Math.max(0, skaters - 2) : null;
  const all = Math.min(skaters, 3 * lines + 2 * pairs), least = Math.max(lines === 1 ? 3 : 2 * lines, all - 2 * pairs), most = Math.min(3 * lines, all - (pairs === 1 ? 2 : pairs));
  return least > most ? null : Math.min(most, Math.max(least, Math.round(all * 0.6)));
}
export const possibleCounts = skaters => upTo(MOST_LINES).flatMap(l => upTo(MOST_LINES).map(p => [l + 1, p + 1])).filter(c => forwardsIn(skaters, c) !== null);

// ── The seats ────────────────────────────────────────────────────────────────
// { line: 0, back: false, spot: 3 } for each skater in the order; who is over has no
// seat. `open` are the places nobody has: players of the other lines take them by turns.
export function seatsFor(skaters, [lines, pairs], forwards, game) {
  const of = linesOf(game), front = upTo(of.length).filter(i => of[i] === 'A'), back = upTo(of.length).filter(i => of[i] === 'D');
  const defenders = Math.min(skaters - forwards, 2 * pairs), share = (all, k, n) => Math.floor(all / n) + (k < all % n ? 1 : 0);
  const unit = (isBack, k) => { const spots = isBack ? back : front, own = isBack ? share(defenders, k, pairs) : share(forwards, k, lines); return spots.map((spot, i) => ({ line: k, back: isBack, spot, open: i >= own })); };
  const all = [...unit(true, 0), ...unit(false, 0), ...upTo(Math.max(lines, pairs)).slice(1).flatMap(k => [...(k < lines ? unit(false, k) : []), ...(k < pairs ? unit(true, k) : [])])];
  return { seats: all.filter(x => !x.open), open: all.filter(x => x.open), lines, pairs };
}
// Who takes an open place: everybody of the other lines (or pairs), one after the
// other. Two open places in one line begin with two different players.
function turnsOf(plan, hole) {
  const mine = upTo(plan.seats.length).filter(i => plan.seats[i].back === hole.back && plan.seats[i].line !== hole.line), before = plan.open.filter(o => o.back === hole.back && o.line === hole.line).indexOf(hole);
  return mine.length > before ? upTo(mine.length).map(i => mine[(i + before) % mine.length]) : [];
}
// The part of a period that each seat is on the ice.
export function partsOf(plan, skaters) {
  const parts = upTo(skaters).map(i => (i < plan.seats.length ? 1 / (plan.seats[i].back ? plan.pairs : plan.lines) : 0));
  for (const hole of plan.open) { const by = turnsOf(plan, hole); for (const i of by) parts[i] += 1 / (hole.back ? plan.pairs : plan.lines) / by.length; }
  return parts;
}

// ── The same time for everybody ──────────────────────────────────────────────
// Period 1 is what the coach has set. In the others two change seats as long as the
// times come nearer to each other, or as fewer players have another line than before.
export function shareOut(parts, unitOf, periods) {
  const n = parts.length, seat = [upTo(n)], total = [...parts], WORTH = 200;      // more than that, and half the team changes the line for a minute
  const moved = (a, b) => (unitOf[a] === unitOf[b] ? 0 : 1);
  for (let p = 1; p < periods; p++) { seat.push([...seat[p - 1]]); for (const i of upTo(n)) total[i] += parts[seat[p][i]]; }
  for (;;) {
    let best = -1e-6, pick = null;
    for (let p = 1; p < periods; p++) for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      const a = seat[p][i], b = seat[p][j]; if (unitOf[a] === unitOf[b]) continue;
      const d = parts[b] - parts[a]; let worse = (2 * d * (total[i] - total[j]) + 2 * d * d) * WORTH;
      for (const q of [p - 1, p + 1]) if (q < periods) worse += moved(seat[q][i], b) + moved(seat[q][j], a) - moved(seat[q][i], a) - moved(seat[q][j], b);
      if (worse < best) { best = worse; pick = [p, i, j, d]; }
    }
    if (!pick) return seat;
    const [p, i, j, d] = pick; [seat[p][i], seat[p][j]] = [seat[p][j], seat[p][i]]; total[i] += d; total[j] -= d;
  }
}

// ── The plan ─────────────────────────────────────────────────────────────────
// The other goalkeeper sits out while the first one plays, and is in no line.
export const otherKeeper = s => (s.keeperChanges && s.names.length > 1 ? (s.names.includes(s.second) && s.second !== s.court[0] ? s.second : [...s.court.slice(1), ...s.bench].filter(Boolean).at(-1) ?? null) : null);
export function skatersOf(s) { const other = otherKeeper(s); return [...s.court.slice(1), ...s.bench].filter(n => n !== null && n !== other); }
export const countOf = s => { const n = skatersOf(s).length; return s.units.count && forwardsIn(n, s.units.count) !== null ? s.units.count : suggested(n); };

// { count, forwards, keeper, other, orders }  orders: one for the match, or one for
// each period. This is what a sheet keeps.
export function lineSheet(s) {
  const skaters = skatersOf(s), count = countOf(s), forwards = forwardsIn(skaters.length, count), base = { count, forwards, keeper: s.court[0], other: otherKeeper(s), share: s.units.share };
  if (!s.units.share || s.periods < 2) return { ...base, orders: [skaters] };
  const plan = seatsFor(skaters.length, count, forwards, s), unitOf = upTo(skaters.length).map(i => (plan.seats[i] ? `${plan.seats[i].back}${plan.seats[i].line}` : ''));
  const orders = shareOut(partsOf(plan, skaters.length), unitOf, s.periods).map(seat => { const order = []; seat.forEach((at, i) => { order[at] = skaters[i]; }); return order; });
  // Who stays in a line keeps the place in it.
  for (let p = 1; p < orders.length; p++) orders[p] = settled(orders[p - 1], orders[p], unitOf);
  return { ...base, orders: orders.map((order, p) => ownOrder(s, p, skaters) ?? order) };
}
function settled(before, now, unitOf) {
  const next = now.map(() => null), rest = [];
  now.forEach((name, i) => { const was = before.indexOf(name); if (unitOf[was] === unitOf[i]) next[was] = name; else rest.push([name, unitOf[i]]); });
  for (const [name, unit] of rest) next[next.findIndex((x, i) => x === null && unitOf[i] === unit)] = name;
  return next;
}
const ownOrder = (s, period, skaters) => { const x = s.units.own.find(e => e.period === period); return x && !x.order.includes(null) && nameKey(x.order) === nameKey(skaters) ? x.order : null; };

// The lines of a sheet, to read: for each period
//   { units: [{ back, line, players: [{ name, pos, moved }], open: [{ pos, by }], court }], over }
export function readLines(x, sheet) {
  const { count, forwards, keeper, orders } = sheet, plan = seatsFor(orders[0].length, count, forwards, x), spots = spotsOf(x);
  return orders.map((order, p) => {
    const inUnit = (isBack, k) => plan.seats.map((seat, i) => ({ ...seat, i })).filter(q => q.back === isBack && q.line === k), before = orders[p - 1];
    // A line is shown with the pair it begins with, and a pair with its line.
    const court = (l, d) => { const row = spots.map(() => null); row[0] = keeper; for (const q of [...inUnit(false, l), ...inUnit(true, d)]) row[q.spot] = order[q.i]; return row; };
    const unit = (isBack, k) => ({
      back: isBack, line: k, court: isBack ? court(k % count[0], k) : court(k, k % count[1]),
      players: inUnit(isBack, k).map(q => ({ name: order[q.i], pos: spots[q.spot][0], moved: !!before && before.indexOf(order[q.i]) !== q.i })),
      open: plan.open.filter(o => o.back === isBack && o.line === k).map(o => ({ pos: spots[o.spot][0], by: turnsOf(plan, o).map(i => order[i]) })),
    });
    return { units: [...upTo(count[0]).map(k => unit(false, k)), ...upTo(count[1]).map(k => unit(true, k))].filter((u, i, all) => u.players.length || (!i && all.every(x => !x.players.length))), over: order.slice(plan.seats.length) };
  });
}
// The part of the match that each skater is on the ice, from 0 to 1.
export function iceOf(x, sheet) {
  const { count, forwards, orders } = sheet, parts = partsOf(seatsFor(orders[0].length, count, forwards, x), orders[0].length), all = new Map(orders[0].map(n => [n, 0]));
  for (const order of orders) order.forEach((name, i) => all.set(name, all.get(name) + parts[i] / orders.length));
  return all;
}
// The largest difference between two skaters, in minutes, to half a minute.
export function gapOf(s, share) {
  const ice = [...iceOf(s, lineSheet({ ...s, units: { ...s.units, share, own: share === s.units.share ? s.units.own : [] } })).values()];
  return ice.length ? Math.round((Math.max(...ice) - Math.min(...ice)) * s.periods * s.minutes * 2) / 2 : 0;
}

// Two players change places, in the whole match or in one period.
export function changePlaces(s, a, b, period = 0) {
  const to = n => (n === a ? b : n === b ? a : n);
  if (!period) return { ...s, court: s.court.map(to), bench: s.bench.map(to), second: otherKeeper(s) === null ? s.second : to(otherKeeper(s)) };
  const order = lineSheet(s).orders[period]; if (!order.includes(a) || !order.includes(b)) return s;
  return { ...s, remade: false, units: { ...s.units, own: [...s.units.own.filter(e => e.period !== period), { period, order: order.map(to) }] } };
}
// The coach chooses how many lines or pairs: the other number stays, or the nearest
// one that works. What fits anyway is not kept, so that it follows the players.
export function chooseCount(s, which, n) {
  const skaters = skatersOf(s).length, now = countOf(s), near = c => Math.abs(c[1 - which] - now[1 - which]);
  const [best] = possibleCounts(skaters).filter(c => c[which] === n).sort((a, b) => near(a) - near(b)), fits = suggested(skaters);
  return best ? { ...s, units: { ...s.units, count: best.every((k, i) => k === fits[i]) ? null : best } } : s;
}
export const linesKey = s => JSON.stringify([s.game, s.names.indexOf(s.court[0]), skatersOf(s).map(n => s.names.indexOf(n)), countOf(s), s.units.share, s.periods]);

// ── For the page and the sheet ───────────────────────────────────────────────
// Each line and each pair of each period, as a block of the plan: who is on the ice
// with it, and all the others with their place.
export function lineBlocks(x, sheet) {
  return readLines(x, sheet).flatMap(({ units, over }, period) => units.map((unit, i) => {
    const label = u => `${u.back ? 'Pair' : 'Line'} ${u.line + 1}`, rest = [];
    for (const k of upTo(MOST_LINES)) for (const u of units.filter(q => q.line === k)) for (const p of u.players) if (!unit.court.includes(p.name)) rest.push({ name: p.name, place: `${label(u)} ${p.pos}`, first: p === u.players.find(q => !unit.court.includes(q.name)) });
    const moved = units.some(u => u.players.some(p => p.moved)), head = sheet.orders.length < 2 || i ? '' : `Period ${period + 1}${!period ? '' : moved ? ', new places in bold' : ', the same lines'}`;
    over.forEach((name, k) => rest.push({ name, place: 'No line', first: !k }));
    return { court: unit.court, bench: rest.map(r => r.name), places: rest, time: [label(unit), sheet.orders.length > 1 ? `period ${period + 1}` : ''], unit: { ...unit, open: unit.open.map(o => ({ ...o, stays: secondTurn(unit, o, units) })) }, period, first: !i, head, moved, over, in: [], out: [], moves: [] };
  }));
}
export function linePlayers(x, sheet) {
  const all = x.periods * x.minutes, ice = iceOf(x, sheet), none = { from: 0, to: 0, notes: [], target: null, field: 0 };
  return x.names.map(name => (name === sheet.keeper || name === sheet.other
    ? { ...none, name, goal: sheet.other === null ? all : all / 2, total: sheet.other === null ? all : all / 2, keeper: true } : { ...none, name, goal: 0, field: half(ice.get(name) * all), total: half(ice.get(name) * all), keeper: false }));
}
// To half a minute, as in the other sports.
const half = m => Math.round(m * 2 + 1e-6) / 2;
export const halfOf = periods => (periods % 2 === 0 ? `period ${periods / 2 + 1}` : periods === 1 ? 'the middle of the match' : `the middle of period ${(periods + 1) / 2}`);
export const goalWords = (x, sheet) => (sheet.keeper === null ? [] : [`In goal: ${sheet.keeper}`, ...(sheet.other === null ? [] : [`From ${halfOf(x.periods)}: ${sheet.other}`])]);
// Who takes an open place comes from the line before or after this one, and so plays two
// turns, one after the other. With four lines one of them has a rest in between.
export function secondTurn(unit, open, units) {
  const all = units.filter(u => u.back === unit.back), apart = u => { const d = Math.abs(u.line - unit.line); return Math.min(d, all.length - d); };
  const stay = open.by.filter(name => apart(all.find(u => u.players.some(p => p.name === name))) === 1);
  return !stay.length ? '' : stay.length === open.by.length ? (stay.length > 1 ? 'Each of them stays on for a second turn.' : 'Stays on for a second turn.') : `${stay.slice(0, -1).join(', ')}${stay.length > 1 ? ' and ' : ''}${stay.at(-1)} ${stay.length > 1 ? 'stay' : 'stays'} on for a second turn.`;
}
// "lines 1, 2, pair 3", to say which stay as they were.
export const unitWords = all => [[false, 'line'], [true, 'pair']].map(([back, word]) => [all.filter(u => u.back === back), word]).filter(([us]) => us.length).map(([us, word]) => `${word}${us.length > 1 ? 's' : ''} ${us.map(u => u.line + 1).join(', ')}`).join(', ');
const several = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const countWords = ([lines, pairs]) => `${several(lines, 'line')} and ${several(pairs, 'pair')}`;
// The line-up: line 1 and pair 1 on the court, everybody else with the own place.
export function lineUp(s) {
  const sheet = lineSheet({ ...s, units: { ...s.units, share: false } }), [first] = lineBlocks(s, sheet), places = [...first.places];
  if (sheet.other !== null) places.push({ name: sheet.other, place: 'Goal, later', first: true });
  return { court: first.court, bench: places.map(p => p.name), places };
}
// What sharing would change, in one line.
export function shareWords(s) {
  const now = gapOf(s, s.units.share), same = gapOf(s, false), shared = gapOf(s, true), half = m => `${Math.floor(m) || (m % 1 ? '' : 0)}${m % 1 ? '½' : ''} ${m > 1 || !m ? 'minutes' : 'minute'}`;
  if (same === shared || (!s.units.share && shared > same)) return now ? `Already as equal as it can be: the largest difference is ${half(now)}.` : 'Everybody already plays the same time.';
  return `Largest difference now: ${half(now)}. ${s.units.share ? 'With the same lines all match' : 'Shared'}: ${half(s.units.share ? same : shared)}.`;
}
