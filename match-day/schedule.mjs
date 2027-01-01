// Match Day: from the line-up to the plan, with names and minutes, and the
// changes the coach makes in it. Who plays when comes from plan.mjs.
import { changesBetween, fairPlan } from './plan.mjs';
import { changePlaces, lineBlocks, linePlayers, lineSheet, linesKey } from './lines.mjs';
import { arranged, canChangeKeeper, frontOf, liberosOf, linesOf, madeOwn, noteOf, refusal, rolesOf, seated, sportOf, spotsOf, ticksFirst } from './teams.mjs';

export const blocksOf = s => s.periods * (s.changes + 1), lengthOf = s => s.minutes / (s.changes + 1);
// In sets, only those that are certain are shared: 2 in best of 3, or all of them.
export const sureOf = s => (sportOf(s).sets && !s.allSets ? (s.periods + 1) / 2 * (s.changes + 1) : blocksOf(s));
const inSet = (s, b) => !!sportOf(s).sets && b % (s.changes + 1) > 0;

// The blocks a player is there for. Who comes in the middle of a block starts
// with the next one.
export function timeThere(s, name) {
  const { from, to } = noteOf(s, name), blocks = blocksOf(s), first = Math.min(blocks - 1, Math.ceil(from / lengthOf(s)));
  return { from: first, to: to === null ? blocks : Math.max(first + 1, Math.min(blocks, Math.floor(to / lengthOf(s)))) };
}

export const secondKeeper = s => (s.second && s.second !== s.court[0] ? s.second : s.bench[0] ?? s.court.slice(1).find(Boolean) ?? null);

// From the last matches, in blocks: more than 0 for who had less than a fair share.
const owedTo = (s, name) => { const all = s.owed?.find(([who]) => who === name); return all ? { owed: all[1] } : {}; };
// What fairPlan needs. As long as this is the same, so is the plan.
export function inputOf(s) {
  const blocks = sureOf(s), goal = sportOf(s).keeper, skip = goal ? 1 : 0, index = name => s.names.indexOf(name), lines = linesOf(s);
  // The front row has lines of its own: who has no tick for one is never in it.
  const notIn = name => { const not = lines.slice(0, frontOf(s)).filter((_, i) => !rolesOf(s, name).includes(sportOf(s).front[i])); return not.length ? { not } : {}; };
  const players = s.names.map(name => ({ ...(liberosOf(s).includes(name) ? { from: blocksOf(s), to: blocksOf(s) } : timeThere(s, name)), noDouble: noteOf(s, name).noDouble, ...notIn(name), ...owedTo(s, name) }));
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
    ...(sportOf(s).sets ? { all: blocksOf(s) } : {}), ...(sportOf(s).apart && !s.before ? { apart: sportOf(s).apart } : {}),
  };
}

let lastKey = null, lastPlan = null;
export const isReady = s => !!s.units || JSON.stringify(inputOf(s)) === lastKey;
function fair(s) {
  const input = inputOf(s), key = JSON.stringify(input);
  if (key !== lastKey) { lastPlan = fairPlan(input); if (sportOf(s).sets) lastPlan = { ...lastPlan, court: ifPlayed(s, input, lastPlan.court) }; lastKey = key; }
  return lastPlan;
}
// The sets that may not be played: those with the least so far, and first who has
// just sat. Who stays on the court keeps the place.
function ifPlayed(s, { players, spots }, sure) {
  const court = [...sure], n = players.length, done = Array.from({ length: n }, (_, p) => sure.filter(row => row.includes(p)).length);
  for (let b = sure.length; b < blocksOf(s); b++) {
    const last = court[b - 1], sat = p => !last.includes(p), there = done.map((_, p) => p).filter(p => players[p].from <= b && b < players[p].to);
    const less = p => done[p] / Math.max(1, b - players[p].from), order = there.sort((p, q) => less(p) - less(q) || sat(q) - sat(p) || p - q);
    order.sort((p, q) => (players[q].noDouble && sat(q)) - (players[p].noDouble && sat(p)));
    const on = order.slice(0, spots.length), row = last.map(p => (on.includes(p) ? p : null)), rest = on.filter(p => !row.includes(p));
    court.push(row.map(p => p ?? rest.shift() ?? null)); for (const p of on) done[p]++;
  }
  return court;
}
// Within a set nobody changes the place: who comes in takes that of the one who
// goes out, also when the coach has changed one half of the set.
function inPlace(s, courts) {
  return courts.reduce((all, court, b) => {
    if (!inSet(s, b)) return [...all, court];
    const row = all[b - 1].map(p => (court.includes(p) ? p : null)), rest = court.filter(p => p !== null && !row.includes(p));
    // First those whose own place is free.
    for (const p of [...rest]) { const i = court.indexOf(p); if (row[i] === null) { row[i] = p; rest.splice(rest.indexOf(p), 1); } }
    return [...all, row.map(p => p ?? rest.shift() ?? null)];
  }, []);
}
// An edit is for one plan. When another one is made, it is gone.
export function settle(before, after) {
  if (after.units) return after.units.own.length && (!before.units || linesKey(before) !== linesKey(after)) ? { ...after, edits: [], remade: true, units: { ...after.units, own: [] } } : after.edits.length ? { ...after, edits: [] } : after;
  if ((!after.edits.length && !after.before) || JSON.stringify(inputOf(before)) === JSON.stringify(inputOf(after))) return after;
  const { before: old, ...rest } = after;
  return after.edits.length ? { ...rest, edits: [], remade: true } : rest;
}

// { blocks: [{ court, bench, time, edited, in, out, moves }], players, words }
//   court    a name or null for each spot, the goalkeeper first
//   players  [{ name, goal, field, total, fair, keeper, note }]  in minutes
export function schedule(s) {
  if (s.units) return byLines(s);
  const plan = fair(s), length = lengthOf(s), goal = sportOf(s).keeper, name = p => (p === null ? null : s.names[p]);
  const base = plan.court.map((row, b) => [...(goal ? [plan.goal[b]] : []), ...row].map(name)).map((court, b) => (frontOf(s) ? arranged(s, court, s.names.filter(n => !court.includes(n) && isThere(s, n, b))).court : court));
  if (s.uncontested) for (let b = 0; b < base.length; b++) base[b] = ticksFirst(s, base[b], base[b - 1] ?? s.court);
  const courts = inPlace(s, base.map((court, b) => s.edits.find(e => e.block === b)?.court ?? court)), sure = courts.slice(0, sureOf(s));
  const blocks = blocksFrom(s, courts).map((x, b) => ({ ...x, edited: s.edits.some(e => e.block === b) }));
  const players = s.names.map((who, p) => {
    const inGoal = goal ? sure.filter(c => c[0] === who).length : 0, all = sure.filter(c => c.includes(who)).length, x = plan.players[p], libero = liberosOf(s).includes(who);
    return { name: who, goal: inGoal * length, field: (all - inGoal) * length, total: all * length, was: x.total * length, target: x.target === null || libero ? null : x.target * length, ...(x.share === undefined ? {} : { share: x.share * length }), keeper: x.target === null && all === inGoal, ...(libero ? { libero } : {}), ...timeThere(s, who), note: noteOf(s, who) };
  });
  return { blocks, players, words: s.names.length ? words(s, courts, base, players) : [] };
}
// The same for a team that plays by lines: a block is a line or a pair of a period.
function byLines(s) {
  const sheet = lineSheet(s), blocks = lineBlocks(s, sheet), empty = Math.max(0, 6 - s.names.length), over = blocks[0]?.over ?? [], words = [];
  if (s.names.length && empty) words.push(empty === 1 ? 'You are one player short: a spot stays empty.' : `You are ${empty} players short: some spots stay empty.`);
  if (over.length) words.push(`${over.join(', ')} ${over.length === 1 ? 'is' : 'are'} in no line. Choose more lines or pairs in step 1.`);
  return { sheet, words, players: linePlayers(s, sheet), blocks: blocks.map(b => ({ ...b, edited: b.first && s.units.own.some(e => e.period === b.period) })) };
}
// From who is where in each block: who comes, who goes, who moves. Also for a
// sheet that was shared.
export function blocksFrom(s, courts) {
  const spot = (row, who) => spotsOf(s)[row.indexOf(who)][0];
  return courts.map((court, b) => {
    const before = courts[b - 1], { in: on, out } = b ? changesBetween(before, court) : { in: [], out: [] };
    return {
      court, bench: s.names.filter(n => !court.includes(n) && !liberosOf(s).includes(n) && isThere(s, n, b)), time: timeOfBlock(s, b),
      in: on.map(who => ({ name: who, pos: spot(court, who) })), out,
      moves: b ? court.filter(who => who !== null && before.includes(who) && spot(before, who) !== spot(court, who)).map(who => ({ name: who, pos: spot(court, who) })) : [],
      // Of a set: all who start it, and in the middle who comes for whom.
      ...(sportOf(s).sets ? { six: inSet(s, b) ? null : court.map((name, i) => ({ name, pos: spotsOf(s)[i][0] })), pairs: inSet(s, b) ? court.flatMap((name, i) => (name !== before[i] ? [{ name, out: before[i], pos: spotsOf(s)[i][0] }] : [])) : [] } : {}),
    };
  });
}
// In football the minutes count up: ["30'", 'half-time']. In basketball and others
// the clock counts down in each period: ['Q1', '4:00 left'], ['Q2', 'start'].
export function timeOfBlock(s, b) {
  const perPeriod = s.changes + 1, period = Math.floor(b / perPeriod) + 1, inside = b % perPeriod, left = s.minutes - inside * lengthOf(s);
  if (sportOf(s).sets) return inside ? [`at ${period === s.periods ? 8 : 13}`, 'points'] : [`Set ${period}`, b >= sureOf(s) ? 'if played' : ''];
  if (!b) return ['Start', ''];
  if (sportOf(s).down) return [`${{ 4: 'Q', 2: 'H' }[s.periods] ?? 'P'}${period}`, inside ? `${Math.floor(left)}:${left % 1 ? '30' : '00'} left` : 'start'];
  return [`${minutes(b * lengthOf(s))}'`, inside ? '' : b * 2 === blocksOf(s) ? 'half-time' : s.periods === 4 ? `quarter ${period}` : `period ${period}`];
}
// In a list, and beside a name: "Q1, 4:00 left" and "Q1 4:00".
export const longTime = (s, b) => (sportOf(s).sets ? `Set ${Math.floor(b / (s.changes + 1)) + 1}${inSet(s, b) ? `, ${timeOfBlock(s, b).join(' ')}` : ''}` : sportOf(s).down ? timeOfBlock(s, b).join(', ').replace(', start', ' start') : timeOfBlock(s, b)[0]);
export const shortTime = (s, b) => (sportOf(s).sets ? longTime(s, b).replace('S', 's').replace(',', '') : sportOf(s).down ? timeOfBlock(s, b).join(' ').replace(/ (left|start)$/, '') : timeOfBlock(s, b)[0]);
const isThere = (s, name, b) => { const { from, to } = timeThere(s, name); return b >= from && b < to; };

// 7.5 is "7½".
export const minutes = m => `${Math.floor(m) || (m % 1 ? '' : 0)}${m % 1 ? '½' : ''}`;

// "10 minutes", "1 set", "1½ sets".
export const amount = (s, n) => `${minutes(n)} ${sportOf(s).sets ? (n > 1 ? 'sets' : 'set') : n === 1 ? 'minute' : 'minutes'}`;

// What the coach should know, in plain words. Nothing is forbidden.
function words(s, courts, base, players) {
  const all = [], empty = Math.max(0, ...courts.map(c => c.slice(frontOf(s)).filter(n => n === null).length));
  if (frontOf(s)) all.push(...frontWords(s, courts));
  if (empty) all.push(empty === 1 ? 'You are one player short: a spot stays empty.' : `You are ${empty} players short: some spots stay empty.`);
  const counted = players.filter(p => p.target !== null), most = (list, by) => list.reduce((a, p) => (by(p) > by(a) || (by(p) === by(a) && p.total !== p.was && a.total === a.was) ? p : a));
  if (s.edits.length && counted.length > 1) {
    const spread = by => Math.max(...counted.map(by)) - Math.min(...counted.map(by));
    if (spread(p => p.total - p.target) > spread(p => p.was - p.target) + 1e-6) {
      const more = most(counted, p => p.total - p.target), less = most(counted, p => p.target - p.total);
      if (more.from === less.from && more.to === less.to) all.push(`${more.name} now plays ${sportOf(s).sets ? amount(s, more.total - less.total) : `${minutes(more.total - less.total)} minutes`} more than ${less.name}.`);
      else {
        const p = most([more, less], x => Math.abs(x.total - x.target)), half = sportOf(s).sets ? 0.5 : 1, by = Math.max(half, Math.round(Math.abs(p.total - p.target) / half) * half);
        all.push(`${p.name} now plays about ${amount(s, by)} ${p.total > p.target ? 'more' : 'less'} than a fair share.`);
      }
    }
  }
  const twice = (rows, name) => rows.some((c, b) => b && isThere(s, name, b) && isThere(s, name, b - 1) && !c.includes(name) && !rows[b - 1].includes(name));
  for (const p of players) if (p.note.noDouble && twice(courts, p.name)) all.push(twice(base, p.name) ? `${p.name} still sits twice in a row: fair minutes come first.` : `${p.name} now sits twice in a row.`);
  // Who comes late or leaves early is not counted here.
  const little = sportOf(s).front ? players.filter(p => !p.from && p.to === courts.length && p.total * 2 < s.periods * s.minutes).map(p => p.name) : [];
  if (little.length) all.push(`${little.length > 3 ? `${little.length} players play` : `${[little.slice(0, -1).join(', '), little.at(-1)].filter(Boolean).join(' and ')} ${little.length > 1 ? 'play' : 'plays'}`} less than half of the match.`);
  return all;
}
// Who is missing in the front row, and from when: a prop, a hooker, or both.
export function frontMissing(s, courts) {
  const row = (sportOf(s).front ?? []).slice(0, frontOf(s)), groups = new Map(); let most = 0;
  for (const role of new Set(row)) {
    const missing = courts.map(c => row.filter((r, i) => r === role && c[i] === null).length), n = Math.max(...missing), b = missing.indexOf(n); if (!n) continue;
    const when = missing.every(k => k === n) ? '' : b ? ` from ${longTime(s, b)}` : ' at the start'; groups.set(when, [...(groups.get(when) ?? []), [n, role]]);
  }
  for (const c of courts) most = Math.max(most, row.filter((_, i) => c[i] === null).length);
  const words = [...groups].map(([when, all]) => `${all.map(([n, role]) => `${n} ${role}${n > 1 ? 's' : ''}`).join(' and ')} ${all.length > 1 || all[0][0] > 1 ? 'are' : 'is'} missing${when}`);
  return most ? { most, words: `Front row: ${words.join(', ')}.`, todo: `Tick ${most === 1 ? 'one more player' : `${most} more players`}, or choose Uncontested scrums.` } : null;
}
function frontWords(s, courts) { const m = frontMissing(s, courts); return m ? [`${m.words} ${m.most === 1 ? 'That place stays' : 'Those places stay'} empty. ${m.todo}`] : []; }

// The coach swaps two in a block. The first block is the line-up itself; in the
// others it is an edit, and gone when the block is as it was.
export function swapInBlock(s, b, one, two) {
  if (s.units) {
    const x = schedule(s).blocks[b], name = at => ('court' in at ? x.court[at.court] : x.bench[at.bench]);
    return name(one) === null || name(two) === null ? s : settle(s, changePlaces(s, name(one), name(two), x.period));
  }
  const block = schedule(s).blocks[b], court = [...block.court], bench = [...block.bench];
  const list = at => ('court' in at ? [court, at.court] : [bench, at.bench]), [la, i] = list(one), [lb, j] = list(two);
  [la[i], lb[j]] = [lb[j], la[i]];
  if (b === 0) {
    const rest = [...s.bench, ...s.court].filter(n => n !== null && !court.includes(n));
    return refusal(s, court, rest) ? s : settle(s, madeOwn(s, seated({ ...s, court, bench: rest })));
  }
  if ((inSet(s, b) && 'court' in one && 'court' in two) || refusal(s, court, bench)) return s;
  const others = s.edits.filter(e => e.block !== b), was = schedule({ ...s, edits: others }).blocks[b].court;
  return { ...s, remade: false, edits: JSON.stringify(court) === JSON.stringify(was) ? others : [...others, { block: b, court }] };
}
export const backToFair = s => ({ ...s, edits: [], remade: false, ...(s.units ? { units: { ...s.units, own: [] } } : {}) });
