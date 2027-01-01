// Match Day: where the six stand in each rotation of a set, at the serve. The six
// starters in the order in which they serve say all of it; the coach can add who
// sets, and for whom the libero comes in.
import { liberosOf, sportOf, spotsOf, rotatedBy } from './teams.mjs';

// From P1 to P6: everybody goes to the place before, and from P1 to the last one.
const turned = (six, k) => six.map((_, i) => six[(i + k) % six.length]);
// The back row of six, who has been there longest first: P5, P6, and P1, who serves.
const BACK = [4, 5, 0];
const both = names => `${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names.at(-1)}`;

// x: a state or a sheet, with the courts of all blocks. One entry for each six:
//   sets     the sets that start with it, from 1
//   rows     the places from left to right, the row at the net first
//   setter, libero   who it is in this set, or null
//   courts   { head, note, said, spots: [{ pos, name, serves, setter, libero, for }] }
//   pairs    who comes for whom in the middle of the set, words: what else to know
export function rotationsOf(x) {
  if (!sportOf(x).sets || !x.names.length) return [];
  const step = x.changes + 1, all = new Map();
  for (let set = 1; set <= x.periods; set++) {
    const six = x.courts[(set - 1) * step], half = x.changes ? x.courts[(set - 1) * step + 1] : null, pairs = half ? half.flatMap((name, i) => (name !== six[i] ? [[name, six[i]]] : [])) : [];
    const points = pairs.length ? (set === x.periods ? 8 : 13) : 0, key = JSON.stringify([six, pairs, points]);
    if (all.has(key)) all.get(key).sets.push(set); else all.set(key, { sets: [set], six, pairs, points });
  }
  return [...all.values()].map(one => ({ ...one, ...inSetOf(x, one) }));
}
function inSetOf(x, { six, pairs, points }) {
  const { setters, relieved, servedFor } = rotatedBy(x), spots = spotsOf(x), first = list => list.find(name => six.includes(name)) ?? null, setter = first(setters), serves = first(servedFor), [libero = null, second] = liberosOf(x), away = libero === null ? [] : relieved.filter(name => six.includes(name));
  const crowd = new Set(), courts = six.map((_, k) => {
    const on = turned(six, k), back = BACK.filter(i => away.includes(on[i])), at = back.find(i => i || on[0] === serves), out = on[at] ?? null;
    if (back.length > 1) for (const i of back) crowd.add(on[i]);
    return {
      head: `Rotation ${k + 1}`, note: setter === null ? '' : `Setter in ${spots[on.indexOf(setter)][0]}`,
      said: out !== null ? `${libero} ${at ? 'is in' : 'serves'} for ${out}.` : back.length ? `${on[0]} serves, then ${libero} comes in.` : '',
      spots: on.map((name, i) => ({ pos: spots[i][0], name: i === at ? libero : name, serves: !i, setter: name !== null && name === setter && i !== at, libero: i === at, ...(i === at ? { for: out } : {}) })),
    };
  });
  const words = [], start = x.bySetter && setter !== null ? courts.findIndex(c => c.note === `Setter in ${spots[0][0]}`) : -1;
  if (crowd.size) words.push(`${both(away.filter(name => crowd.has(name)))} are in the back row together in some rotations. The libero can only be in for one of them.`);
  if (second && away.length) words.push(`Two liberos: ${libero} is drawn, ${second} can take the same places.`);
  if (pairs.length) words.push(`At ${points} points: ${pairs.map(([name, out]) => `${name ?? 'nobody'} for ${out ?? 'nobody'}`).join(', ')}, each in the same place.`);
  const row = net => spots.filter(([, far]) => (far > 300) === net).sort((a, b) => a[2] - b[2]).map(([pos]) => pos);
  return {
    setter, libero, away, words, rows: [row(true), row(false)],
    // By setter: the same rotations, from the one with the setter in P1.
    courts: start < 0 ? courts : turned(courts, start).map((c, i) => ({ ...c, head: c.note, note: (i + start) % courts.length ? '' : 'The set starts here' })),
  };
}
// What the two letters mean, for the page and the paper.
export const marksOf = one => [one.setter === null ? '' : `S is the setter, ${one.setter}.`, one.libero === null || !one.away.length ? '' : `L is the libero, ${one.libero}.`].filter(Boolean).join(' ');
export const setsOf = one => `set${one.sets.length > 1 ? 's' : ''} ${both(one.sets)}`;
