// Match Day: who starts in the next match. Who begins on the bench can never have every
// turn, so a player who is behind from the last matches comes into the start, in place of
// one who is not, when the shares are fairer then. Nobody goes to a place where it is not
// known that he can play; about that the coach is asked.
import { unfairness } from './plan.mjs';
import { inputOf, secondKeeper } from './schedule.mjs';
import { canChangeKeeper, refusal, sportOf, spotsOf } from './teams.mjs';

const ENOUGH = 0.1;   // in turns, squared: less than this is nothing to change a team for

// s       the coach's own line-up, with what the last matches say
// knows   (name, place) => can he play there
// Gives { state, ask }: the line-up with the new start, and one more change that would make
// it fairer but that only the coach can answer, { on, off, place }, or null. A player who
// comes on takes the place of the one who sits, or the place of a third one who moves there.
export function fairStart(s, knows) {
  const owed = name => s.owed?.find(([who]) => who === name)?.[1] ?? 0, spots = spotsOf(s), skip = sportOf(s).keeper ? 1 : 0;
  const stays = skip && s.keeperChanges && canChangeKeeper(s) ? secondKeeper(s) : null, moved = new Set();
  let now = { court: s.court, bench: s.bench };
  if (!s.owed) return { state: s, ask: null };
  const input = inputOf(s), index = name => s.names.indexOf(name), cost = court => unfairness({ ...input, start: court.slice(skip).map(name => (name === null ? null : index(name))) });
  // Two players with the same numbers are the same for the minutes: each kind is measured once.
  const kind = name => JSON.stringify(input.players[index(name)]), free = name => name !== null && input.players[index(name)].from === 0 && !moved.has(name);
  const swapped = (on, i, k) => ({ court: now.court.map((n, at) => (at === k ? on : at === i ? now.court[k] : n)), bench: now.bench.map(n => (n === on ? now.court[i] : n)) });
  let is = cost(now.court);
  // ways: (who comes on, the place that gets free) => the places he could take, this one first
  const best = ways => {
    const seen = new Map(), all = [];
    now.bench.forEach((on, j) => { if (owed(on) > 0 && free(on) && on !== stays) now.court.forEach((off, i) => {
      if (i < skip || !free(off) || owed(off) >= owed(on)) return;
      for (const k of ways(on, i)) {
        const next = swapped(on, i, k), key = `${kind(on)} ${kind(off)}`; if (refusal(s, next.court, next.bench)) continue;
        if (!seen.has(key)) seen.set(key, cost(next.court)); all.push({ on, off, place: spots[i][0], next, cost: seen.get(key), i, j, by: k === i ? 0 : 1, k });
      }
    }); });
    return all.filter(x => x.cost < is - ENOUGH).sort((a, b) => a.cost - b.cost || a.by - b.by || owed(b.on) - owed(a.on) || owed(a.off) - owed(b.off) || a.j - b.j || a.i - b.i || a.k - b.k)[0];
  };
  const known = (on, i) => [...(knows(on, spots[i][0]) ? [i] : []), ...now.court.flatMap((who, k) => (k >= skip && k !== i && free(who) && knows(on, spots[k][0]) && knows(who, spots[i][0]) ? [k] : []))];
  for (let x; moved.size < s.names.length && (x = best(known));) { for (const name of [x.on, x.off, now.court[x.k]]) moved.add(name); now = x.next; is = x.cost; }
  const no = (on, place) => s.starts.quiet.includes(on) || s.starts.no.some(x => x[0] === on && x[1] === place), ask = best((on, i) => (no(on, spots[i][0]) ? [] : [i]));
  return { state: { ...s, ...now }, ask: ask ? { on: ask.on, off: ask.off, place: ask.place } : null };
}
