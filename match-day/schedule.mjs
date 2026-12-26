// Match Day: from the line-up to the plan, with names and minutes, and the
// changes the coach makes in it. Who plays when comes from plan.mjs.
import { changesBetween, fairPlan } from './plan.mjs';
import { GAMES, canChangeKeeper, linesOf, noteOf, spotsOf } from './teams.mjs';

const hasGoal = s => GAMES[s.game].sport === 'football';
export const blocksOf = s => s.periods * (s.changes + 1), lengthOf = s => s.minutes / (s.changes + 1);

// The blocks a player is there for. Who comes in the middle of a block starts
// with the next one.
export function timeThere(s, name) {
  const { from, to } = noteOf(s, name), blocks = blocksOf(s), first = Math.min(blocks - 1, Math.ceil(from / lengthOf(s)));
  return { from: first, to: to === null ? blocks : Math.max(first + 1, Math.min(blocks, Math.floor(to / lengthOf(s)))) };
}

export const secondKeeper = s => (s.second && s.second !== s.court[0] ? s.second : s.bench[0] ?? s.court.slice(1).find(Boolean) ?? null);

// What fairPlan needs. As long as this is the same, so is the plan.
export function inputOf(s) {
  const blocks = blocksOf(s), goal = hasGoal(s), skip = goal ? 1 : 0, index = name => s.names.indexOf(name), lines = linesOf(s);
  const players = s.names.map(name => ({ ...timeThere(s, name), noDouble: noteOf(s, name).noDouble }));
  const there = (name, b) => name !== null && players[index(name)].from <= b && b < players[index(name)].to;
  const change = goal && s.keeperChanges && canChangeKeeper(s), second = secondKeeper(s);
  return {
    players, blocks, spots: spotsOf(s).slice(skip).map(([pos], i) => ({ pos, line: lines[i + skip] })),
    start: s.court.slice(skip).map(name => (name === null ? null : index(name))),
    // When the goalkeeper is not there, the other one is in goal, or anybody.
    goal: goal && s.court[0] !== null ? Array.from({ length: blocks }, (_, b) => {
      const two = [s.court[0], second], order = change && b >= blocks / 2 ? two.reverse() : two;
      return index([...order, ...s.names].find(name => there(name, b)) ?? null);
    }) : [],
  };
}

let lastKey = null, lastPlan = null;
export const isReady = s => JSON.stringify(inputOf(s)) === lastKey;
function fair(s) {
  const input = inputOf(s), key = JSON.stringify(input);
  if (key !== lastKey) { lastPlan = fairPlan(input); lastKey = key; }
  return lastPlan;
}
// An edit is for one plan. When another one is made, it is gone.
export function settle(before, after) {
  return after.edits.length && JSON.stringify(inputOf(before)) !== JSON.stringify(inputOf(after)) ? { ...after, edits: [], remade: true } : after;
}

// { blocks: [{ court, bench, time, edited, in, out, moves }], players, words }
//   court    a name or null for each spot, the goalkeeper first
//   players  [{ name, goal, field, total, fair, keeper, note }]  in minutes
export function schedule(s) {
  const plan = fair(s), length = lengthOf(s), goal = hasGoal(s), name = p => (p === null ? null : s.names[p]);
  const base = plan.court.map((row, b) => [...(goal ? [plan.goal[b]] : []), ...row].map(name));
  const courts = base.map((court, b) => s.edits.find(e => e.block === b)?.court ?? court);
  const blocks = blocksFrom(s, courts).map((x, b) => ({ ...x, edited: courts[b] !== base[b] }));
  const players = s.names.map((who, p) => {
    const inGoal = goal ? courts.filter(c => c[0] === who).length : 0, all = courts.filter(c => c.includes(who)).length, x = plan.players[p];
    return { name: who, goal: inGoal * length, field: (all - inGoal) * length, total: all * length, was: x.total * length, target: x.target === null ? null : x.target * length, keeper: x.target === null && all === inGoal, ...timeThere(s, who), note: noteOf(s, who) };
  });
  return { blocks, players, words: s.names.length ? words(s, courts, base, players) : [] };
}
// From who is where in each block: who comes, who goes, who moves. Also for a
// sheet that was shared.
export function blocksFrom(s, courts) {
  const spot = (row, who) => spotsOf(s)[row.indexOf(who)][0];
  return courts.map((court, b) => {
    const before = courts[b - 1], { in: on, out } = b ? changesBetween(before, court) : { in: [], out: [] };
    return {
      court, bench: s.names.filter(n => !court.includes(n) && isThere(s, n, b)), time: timeOfBlock(s, b),
      in: on.map(who => ({ name: who, pos: spot(court, who) })), out,
      moves: b ? court.filter(who => who !== null && before.includes(who) && spot(before, who) !== spot(court, who)).map(who => ({ name: who, pos: spot(court, who) })) : [],
    };
  });
}
// In football the minutes count up: ["30'", 'half-time']. In basketball the clock
// counts down in each period: ['Q1', '4:00 left'], ['Q2', 'start'].
export function timeOfBlock(s, b) {
  const perPeriod = s.changes + 1, period = Math.floor(b / perPeriod) + 1, inside = b % perPeriod, left = s.minutes - inside * lengthOf(s);
  if (!b) return ['Start', ''];
  if (!hasGoal(s)) return [`${{ 4: 'Q', 2: 'H' }[s.periods] ?? 'P'}${period}`, inside ? `${Math.floor(left)}:${left % 1 ? '30' : '00'} left` : 'start'];
  return [`${minutes(b * lengthOf(s))}'`, inside ? '' : b * 2 === blocksOf(s) ? 'half-time' : s.periods === 4 ? `quarter ${period}` : `period ${period}`];
}
// In a list, and beside a name: "Q1, 4:00 left" and "Q1 4:00".
export const longTime = (s, b) => (hasGoal(s) ? timeOfBlock(s, b)[0] : timeOfBlock(s, b).join(', ').replace(', start', ' start'));
export const shortTime = (s, b) => (hasGoal(s) ? timeOfBlock(s, b)[0] : timeOfBlock(s, b).join(' ').replace(/ (left|start)$/, ''));
const isThere = (s, name, b) => { const { from, to } = timeThere(s, name); return b >= from && b < to; };

// 7.5 is "7½".
export const minutes = m => `${Math.floor(m) || (m % 1 ? '' : 0)}${m % 1 ? '½' : ''}`;

// What the coach should know, in plain words. Nothing is forbidden.
function words(s, courts, base, players) {
  const all = [], empty = Math.max(0, ...courts.map(c => c.filter(n => n === null).length));
  if (empty) all.push(empty === 1 ? 'You are one player short: a spot stays empty.' : `You are ${empty} players short: some spots stay empty.`);
  const counted = players.filter(p => p.target !== null), most = (list, by) => list.reduce((a, p) => (by(p) > by(a) || (by(p) === by(a) && p.total !== p.was && a.total === a.was) ? p : a));
  if (s.edits.length && counted.length > 1) {
    const spread = by => Math.max(...counted.map(by)) - Math.min(...counted.map(by));
    if (spread(p => p.total - p.target) > spread(p => p.was - p.target) + 1e-6) {
      const more = most(counted, p => p.total - p.target), less = most(counted, p => p.target - p.total);
      if (more.from === less.from && more.to === less.to) all.push(`${more.name} now plays ${minutes(more.total - less.total)} minutes more than ${less.name}.`);
      else {
        const p = most([more, less], x => Math.abs(x.total - x.target)), by = Math.max(1, Math.round(Math.abs(p.total - p.target)));
        all.push(`${p.name} now plays about ${by} ${by === 1 ? 'minute' : 'minutes'} ${p.total > p.target ? 'more' : 'less'} than a fair share.`);
      }
    }
  }
  const twice = (rows, name) => rows.some((c, b) => b && isThere(s, name, b) && isThere(s, name, b - 1) && !c.includes(name) && !rows[b - 1].includes(name));
  for (const p of players) if (p.note.noDouble && twice(courts, p.name)) all.push(twice(base, p.name) ? `${p.name} still sits twice in a row: fair minutes come first.` : `${p.name} now sits twice in a row.`);
  return all;
}

// The coach swaps two in a block. The first block is the line-up itself; in the
// others it is an edit, and gone when the block is as it was.
export function swapInBlock(s, b, one, two) {
  const block = schedule(s).blocks[b], court = [...block.court], bench = [...block.bench];
  const list = at => ('court' in at ? [court, at.court] : [bench, at.bench]), [la, i] = list(one), [lb, j] = list(two);
  [la[i], lb[j]] = [lb[j], la[i]];
  if (b === 0) {
    const rest = [...s.bench, ...s.court].filter(n => n !== null && !court.includes(n));
    return settle(s, { ...s, court: court.map(n => n ?? rest.shift() ?? null), bench: rest });
  }
  const others = s.edits.filter(e => e.block !== b), was = schedule({ ...s, edits: others }).blocks[b].court;
  return { ...s, remade: false, edits: JSON.stringify(court) === JSON.stringify(was) ? others : [...others, { block: b, court }] };
}
export const backToFair = s => ({ ...s, edits: [], remade: false });
