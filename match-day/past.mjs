// Match Day: the matches a coach has kept, on this device only. One entry for each
// match: the day, the sport, and for each player the minutes and the fair share.
// An entry keeps what the plan said; the coach can correct it.
import { markOf, packTeam } from './carry.mjs';
import { schedule } from './schedule.mjs';
import { GAMES, MOST, SPORTS, sportOf } from './teams.mjs';

export const PAST_KEPT = 40, PAST_SHOWN = 5, PAST_LONGEST = 240, PAST_ALONG = 10;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// open: the entry that belongs to the plan on the page, or null.
// A player is [name, minutes, share], and [name, minutes, share, 1] who was not there.
// Who is in goal for the whole match has no share (null) and is not counted.
export const noPast = () => ({ matches: [], open: null });
export const dayOf = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-');
export function dayWords(day, short = false) { const [, month, date] = day.split('-').map(Number); return short ? [String(date), MONTHS[month - 1].slice(0, 3)] : `${date} ${MONTHS[month - 1]}`; }

const isMinutes = x => typeof x === 'number' && x >= 0 && x <= PAST_LONGEST;
export function isMatch(m) {
  return !!m && Number.isInteger(m.id) && m.id > 0 && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(m.day) && Object.hasOwn(SPORTS, m.sport) && typeof m.mark === 'string'
    && Array.isArray(m.players) && m.players.length > 0 && m.players.length <= MOST && new Set(m.players.map(p => p?.[0])).size === m.players.length
    && m.players.every(p => Array.isArray(p) && typeof p[0] === 'string' && p[0] && isMinutes(p[1]) && (p[2] === null || isMinutes(p[2])) && (p[3] === undefined || p[3] === 1));
}
// What is on the device; anything else than that is no match.
export function readPast(text) {
  try {
    const { v, matches, open } = JSON.parse(text); if (v !== 1 || !Array.isArray(matches)) return noPast();
    const good = matches.filter((m, i) => isMatch(m) && matches.findIndex(x => x?.id === m.id) === i);
    return { matches: good, open: good.some(m => m.id === open) ? open : null };
  } catch { return noPast(); }
}
export const writePast = past => JSON.stringify({ v: 1, ...past });

// Only sports with minutes: not in sets and not by lines.
export const hasPast = s => !s.units && !sportOf(s).sets;
const teamMark = s => markOf(packTeam(s));
// Does the plan on the page belong to a match that is kept already?
//   'kept'     yes, and it is still the same plan
//   'changed'  the plan is another one, on the same day: the coach corrects it
//   'new'      no. Another day with another plan is another match.
export function pastOf(past, s, today) {
  const m = past.matches.find(x => x.id === past.open);
  if (!m || m.sport !== GAMES[s.game].sport) return 'new';
  return m.mark === teamMark(s) ? 'kept' : m.day === today ? 'changed' : 'new';
}
// One match is one entry, however often the coach taps.
export function keepPast(past, s, today) {
  const is = pastOf(past, s, today); if (!hasPast(s) || !s.names.length || is === 'kept') return past;
  const old = is === 'changed' ? past.matches.find(m => m.id === past.open) : null, { sport } = GAMES[s.game];
  const match = { id: old?.id ?? Math.max(0, ...past.matches.map(m => m.id)) + 1, day: old?.day ?? today, sport, mark: teamMark(s), players: schedule(s).players.map(p => [p.name, p.total, p.target]) };
  const matches = old ? past.matches.map(m => (m === old ? match : m)) : [...past.matches, match], many = matches.filter(m => m.sport === sport);
  return { matches: many.length > PAST_KEPT ? matches.filter(m => m !== many[0]) : matches, open: match.id };
}
export const nextPast = past => ({ ...past, open: null });
// before: the entry as it was, or null when there was none. This is undo.
export function putPast(past, id, before, open) {
  const at = past.matches.findIndex(m => m.id === id), rest = past.matches.filter(m => m.id !== id);
  const matches = !before ? rest : at >= 0 ? past.matches.map(m => (m.id === id ? before : m)) : [...rest, before].sort((a, b) => a.id - b.id);
  return { matches, open: matches.some(m => m.id === open) ? open : null };
}
const withPlayer = (past, id, name, make) => ({ ...past, matches: past.matches.map(m => (m.id === id ? { ...m, players: m.players.map(p => (p[0] === name ? make(p) : p)) } : m)) });
export function setPastMinutes(past, id, name, minutes) { const n = Math.round(minutes * 2) / 2; return isMinutes(n) ? withPlayer(past, id, name, p => [p[0], n, ...p.slice(2)]) : past; }
export const setPastAway = (past, id, name, away) => withPlayer(past, id, name, p => [...p.slice(0, 3), ...(away ? [1] : [])]);
export const dropPast = (past, id) => putPast(past, id, null, past.open);
export function forgetPast(past, sport) { const matches = past.matches.filter(m => m.sport !== sport); return { matches, open: matches.some(m => m.id === past.open) ? past.open : null }; }

// The table: a row for each player of the team, then those of the same matches who are
// not in it today. With a team that has no match yet, all matches of the sport.
// ahead: minutes more than the fair share, over all matches the player was at. In each
// match all shares together are all minutes, also after a correction. fair: in how many
// of these the player has a share.
export function pastTable(past, sport, names) {
  const all = past.matches.filter(m => m.sport === sport), ours = all.filter(m => m.players.some(([name]) => names.includes(name))), matches = ours.length ? ours : all;
  const parts = matches.map(m => { const on = m.players.filter(p => p[2] !== null && !p[3]), sum = i => on.reduce((a, p) => a + p[i], 0); return sum(2) ? sum(1) / sum(2) : 0; });
  const others = [...new Set(matches.flatMap(m => m.players.map(p => p[0])))].filter(n => !names.includes(n)), shown = matches.slice(-PAST_SHOWN);
  const row = name => {
    let total = 0, count = 0, ahead = 0, fair = 0;
    const cells = matches.map((m, i) => {
      const p = m.players.find(x => x[0] === name); if (!p) return null;
      const [, minutes, share, away] = p; if (!away) { total += minutes; count++; if (share !== null) { ahead += minutes - share * parts[i]; fair++; } }
      return { id: m.id, minutes, away: !!away, goal: share === null };
    });
    return { name, here: names.includes(name), cells: cells.slice(-shown.length), total, count, ahead, fair };
  };
  return { matches: shown, count: matches.length, rows: (shown.length ? [...names, ...others] : []).map(row) };
}

// With a team that goes to the app on the home screen: the last matches, as text.
export function packPast(past, sport) {
  const all = past.matches.filter(m => m.sport === sport).slice(-PAST_ALONG), names = [...new Set(all.flatMap(m => m.players.map(p => p[0])))];
  return all.length ? btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([1, sport, names, past.open, all.map(m => [m.id, m.day, m.mark, m.players.map(([name, ...more]) => [names.indexOf(name), ...more])])])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';
}
export function unpackPast(text) {
  try {
    const raw = atob(String(text).replace(/-/g, '+').replace(/_/g, '/')), [version, sport, names, open, all] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
    return version === 1 ? readPast(writePast({ matches: all.map(([id, day, mark, players]) => ({ id, day, sport, mark, players: players.map(([i, ...more]) => [names[i], ...more]) })), open })) : noPast();
  } catch { return noPast(); }
}
