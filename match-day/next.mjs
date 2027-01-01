// Match Day: who starts in the next match. Who begins on the bench can never have every
// turn, so a player who is behind from the last matches comes into the start, in place of
// one who is not, when the shares are fairer then. Nobody goes to a place where it is not
// known that he can play; such a change is only proposed.
import { unfairness } from './plan.mjs';
import { inputOf, secondKeeper } from './schedule.mjs';
import { canChangeKeeper, refusal, sportOf, spotsOf } from './teams.mjs';

const ENOUGH = 0.1;   // in turns, squared: less than this is nothing to change a team for

// s       a line-up with what the last matches say, before anybody was moved
// knows   (name, place) => can he play there
// Gives { state, ask }: the line-up with the new start, and one more change that would make
// it fairer but that only the coach can answer, { on, off, place }, or null.
export function fairStart(s, knows) {
  const owed = name => s.owed?.find(([who]) => who === name)?.[1] ?? 0, spots = spotsOf(s), skip = sportOf(s).keeper ? 1 : 0;
  const stays = skip && s.keeperChanges && canChangeKeeper(s) ? secondKeeper(s) : null, moved = [];
  let now = { court: s.court, bench: s.bench };
  if (!s.owed) return { state: s, ask: null };
  const input = inputOf(s), index = name => s.names.indexOf(name), cost = court => unfairness({ ...input, start: court.slice(skip).map(name => (name === null ? null : index(name))) });
  // Two players with the same numbers are the same for the minutes: each kind is measured once.
  const kind = name => JSON.stringify(input.players[index(name)]), here = name => name !== null && input.players[index(name)].from === 0;
  const swapped = (on, off) => ({ court: now.court.map(n => (n === off ? on : n)), bench: now.bench.map(n => (n === on ? off : n)) });
  let is = cost(now.court);
  const best = may => {
    const seen = new Map(), all = [];
    now.bench.forEach((on, j) => { if (owed(on) > 0 && here(on) && on !== stays) now.court.forEach((off, i) => {
      if (i < skip || !here(off) || owed(off) >= owed(on) || !may(on, spots[i][0])) return;
      const next = swapped(on, off), key = `${kind(on)} ${kind(off)}`; if (refusal(s, next.court, next.bench)) return;
      if (!seen.has(key)) seen.set(key, cost(next.court)); all.push({ on, off, place: spots[i][0], next, cost: seen.get(key), i, j });
    }); });
    return all.filter(x => x.cost < is - ENOUGH).sort((a, b) => a.cost - b.cost || owed(b.on) - owed(a.on) || owed(a.off) - owed(b.off) || a.j - b.j || a.i - b.i)[0];
  };
  for (let x; moved.length < spots.length && (x = best(knows));) { now = x.next; is = x.cost; moved.push([x.on, x.off]); }
  const ask = best(() => true);
  return { state: { ...s, ...now, starts: { moved, ok: s.starts?.ok ?? [] } }, ask: ask ? { on: ask.on, off: ask.off, place: ask.place } : null };
}
