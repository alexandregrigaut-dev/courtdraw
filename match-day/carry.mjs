// Match Day: a whole line-up as text, to take it from the browser to the app on
// the home screen. The link of a shared sheet carries the finished plan; this one
// carries what the coach works on: the list, the spots, the wishes, the changes.
import { complete, isState, liberosOf, sportOf, trainedOf, rotatedBy } from './teams.mjs';

const VERSION = 1;
export function packTeam(s) {
  const at = name => (name === null ? -1 : s.names.indexOf(name)), typed = s.text === s.names.join('\n') ? 0 : s.text;
  const parts = [VERSION, s.game, s.formation, s.names, typed, s.court.map(at), s.bench.map(at), [s.periods, s.minutes, s.changes], +s.keeperChanges, at(s.second),
    s.notes.map(x => [at(x.name), x.from, x.to, +x.noDouble]), s.edits.map(e => [e.block, e.court.map(at)]), +s.remade, ...(sportOf(s).sets ? [liberosOf(s).map(at), +!!s.allSets, ...turnsIn(s, at)] : []), ...(sportOf(s).front ? [trainedOf(s).map(at), +!!s.uncontested, ...(s.onlyProp || s.onlyHooker ? [(s.onlyProp ?? []).map(at), (s.onlyHooker ?? []).map(at)] : [])] : []), ...(s.units ? [[s.units.count, +s.units.share, s.units.own.map(e => [e.period, e.order.map(at)])]] : [])];
  // What the last matches say, always at the end.
  const owed = (s.owed ?? []).map(([name, n]) => [at(name), n]).filter(([i]) => i >= 0), last = { ...(owed.length ? { owed } : {}), ...(s.alone ? { alone: true } : {}), ...(sportOf(s).apart && !s.before ? { apart: true } : {}), ...(s.starts ? { starts: startsOut(s.starts, n => (n === null || s.names.includes(n) ? at(n) : n)) } : {}) };
  if (Object.keys(last).length) parts.push(last);
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(parts)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// The coach's own line-up: a number for who is in the list, the name for who is not there.
function startsOut({ base, renamed, ok, no, quiet, own }, at) { const places = list => list.map(([name, place]) => [at(name), place]); return [base.court.map(at), base.bench.map(at), +!!base.typed, renamed.map(x => x.map(at)), places(ok), places(no), quiet.map(at), +!!own]; }
function startsIn([court, bench, typed, renamed, ok, no, quiet, own], name) { const places = list => list.map(([i, place]) => [name(i), place]); return { base: { court: court.map(name), bench: bench.map(name), ...(typed ? { typed: true } : {}) }, renamed: renamed.map(x => x.map(name)), ok: places(ok), no: places(no), quiet: quiet.map(name), ...(own ? { own: true } : {}) }; }
// Setter and libero in the rotations, only when there is something to say.
function turnsIn(s, at) {
  const all = [...Object.values(rotatedBy(s)).map(list => list.map(at)), +!!s.bySetter, +!!s.rotations];
  return all.some(x => (Array.isArray(x) ? x.length : x)) ? [all] : [];
}
function turnsFrom([setters, relieved, servedFor, bySetter, rotations], name) {
  const lists = Object.entries({ setters, relieved, servedFor }).filter(([, list]) => list.length).map(([key, list]) => [key, list.map(name)]);
  return { ...Object.fromEntries(lists), ...(bySetter ? { bySetter: true } : {}), ...(rotations ? { rotations: true } : {}) };
}
// The line-up, or null: a link can be cut, and anybody can write one.
export function unpackTeam(text) {
  try {
    const raw = atob(String(text).replace(/-/g, '+').replace(/_/g, '/')), bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
    const parts = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), last = parts.at(-1)?.constructor === Object ? parts.pop() : {};
    const [version, game, formation, names, typed, court, bench, [periods, minutes, changes], keeperChanges, second, notes, edits, remade, liberos, allSets, onlyProp, onlyHooker] = parts, { sets: bySets, front } = sportOf({ game });
    const name = i => (i === -1 ? null : names[i]);
    const s = complete({ game, formation, text: typed === 0 ? names.join('\n') : typed, names, court: court.map(name), bench: bench.map(name), periods, minutes, changes, keeperChanges: !!keeperChanges, second: name(second),
      notes: notes.map(([who, from, to, noDouble]) => ({ name: name(who), from, to, noDouble: !!noDouble })), edits: edits.map(([block, spots]) => ({ block, court: spots.map(name) })), remade: !!remade, ...(front && liberos?.length ? { trained: liberos.map(name) } : {}), ...(front && onlyProp?.length ? { onlyProp: onlyProp.map(name) } : {}), ...(front && onlyHooker?.length ? { onlyHooker: onlyHooker.map(name) } : {}), ...(front && allSets ? { uncontested: true } : {}), ...(liberos && !bySets && !front ? { units: { count: liberos[0], share: !!liberos[1], own: liberos[2].map(([period, order]) => ({ period, order: order.map(name) })) } } : {}), ...(bySets && liberos?.length ? { liberos: liberos.map(name) } : {}), ...(allSets && !front ? { allSets: true } : {}), ...(bySets && onlyProp ? turnsFrom(onlyProp, name) : {}) , ...(last.owed ? { owed: last.owed.map(([i, n]) => [name(i), n]) } : {}), ...(last.alone ? { alone: true } : {}), ...(last.starts ? { starts: startsIn(last.starts, i => (typeof i === 'string' ? i : name(i))) } : {}), ...(sportOf({ game }).apart && !last.apart ? { before: true } : {}) });
    return version === VERSION && names.every(n => typeof n === 'string') && isState(s) ? s : null;
  } catch { return null; }
}
// Short, so that a line-up that was answered is known again without its names.
export function markOf(text) {
  let n = 5381;
  for (const c of text) n = (n * 33 + c.charCodeAt(0)) % 4294967296;
  return `${text.length}-${n.toString(36)}`;
}
