// Match Day: the matches a coach has kept, on this device only. One entry for each
// match: the day, the sport, and for each player the minutes and the fair share.
// An entry keeps what the plan said; the coach can correct it.
import { markOf, packTeam } from './carry.mjs';
import { lengthOf, schedule } from './schedule.mjs';
import { fairStart } from './next.mjs';
import { GAMES, MOST, SPORTS, coachStart, newStart, oldStart, ownStart, sportOf, spotsOf } from './teams.mjs';

export const PAST_KEPT = 40, PAST_SHOWN = 5, PAST_LONGEST = 240, PAST_ALONG = 10;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// open: the entry that belongs to the plan on the page, or null.
// A player is [name, minutes, share], and [name, minutes, share, 1] who was not there.
// Who is in goal for the whole match has no share (null) and is not counted.
// places: for each player the places he had in the plan. What is not there is not known.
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
    for (const m of good) if (m.places !== undefined && !(Array.isArray(m.places) && m.places.length === m.players.length && m.places.every(list => Array.isArray(list) && list.every(x => typeof x === 'string')))) delete m.places;
    return { matches: good, open: good.some(m => m.id === open) ? open : null };
  } catch { return noPast(); }
}
export const writePast = past => JSON.stringify({ v: 1, ...past });

// Only sports with minutes: not in sets and not by lines.
export const hasPast = s => !s.units && !sportOf(s).sets;
// The switch alone makes no other plan; what is owed does.
const teamMark = ({ alone, starts, ...s }) => markOf(packTeam(s));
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
  const { blocks, players } = schedule(s), places = players.map(p => [...new Set(blocks.flatMap(b => b.court.flatMap((name, i) => (name === p.name ? [spotsOf(s)[i][0]] : []))))]);
  const match = { id: old?.id ?? Math.max(0, ...past.matches.map(m => m.id)) + 1, day: old?.day ?? today, sport, mark: teamMark(s), players: players.map(p => [p.name, p.total, p.share ?? p.target]), places };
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

// ── The next plan ────────────────────────────────────────────────────────────
// The matches the plan on the page can look back at: never at itself.
const earlier = (past, s, today) => (pastOf(past, s, today) === 'new' ? past : dropPast(past, past.open));
export const canShare = (past, s, today) => hasPast(s) && s.bench.length > 0 && pastTable(earlier(past, s, today), GAMES[s.game].sport, s.names).rows.some(r => r.here && r.fair);
// Has the player had this place, in a plan the coach has kept, or has he agreed to it?
const knows = (past, s) => { const all = past.matches.filter(m => m.sport === GAMES[s.game].sport); return (name, place) => !!s.starts?.ok.some(x => x[0] === name && x[1] === place) || all.some(m => { const list = m.places?.[m.players.findIndex(p => p[0] === name)]; return Array.isArray(list) && list.includes(place); }); };
// In blocks: how far each player is behind the others.
function behind(past, s) {
  if (!hasPast(s) || !s.bench.length) return [];
  const inGoal = sportOf(s).keeper && !s.keeperChanges ? s.court[0] : null, rows = pastTable(past, GAMES[s.game].sport, s.names).rows.filter(r => r.here && r.name !== inGoal), mean = rows.reduce((a, r) => a + r.ahead, 0) / rows.length;
  return rows.map(r => [r.name, (mean - r.ahead) / lengthOf(s)]);
}
// In quarters, so that half a minute corrected in the table does not turn the whole plan
// around, and at most one block.
const owedIn = (past, s) => behind(past, s).map(([name, n]) => [name, Math.round(Math.max(-1, Math.min(1, n)) * 4) / 4]).filter(([, n]) => n);
// Whom the page names: at least half a block behind, and the plan looks after them.
export const farBehind = (past, s, today) => (s.alone ? [] : behind(earlier(past, s, today), s).filter(([who, n]) => n > 0.5 - 1e-9 && s.owed?.some(([name, q]) => name === who && q > 0)).map(([name]) => name));
// And who is more than two turns behind: that is too much for one match.
export const wayBehind = (past, s, today) => { const far = farBehind(past, s, today); return behind(earlier(past, s, today), s).filter(([who, n]) => n > 2 + 1e-9 && far.includes(who)).map(([name]) => name); };
function owing({ owed, ...s }, past) { const now = s.alone ? [] : owedIn(past, s); return now.length ? { ...s, owed: now } : s; }
// A team with what the last matches say. The plan of a match that is kept stays as it was
// played, whatever the coach corrects or deletes later. Before every match who starts is
// found again, from the coach's own line-up; in one he has changed for this match nobody is moved.
export function withLast(past, s, today) {
  if (pastOf(past, s, today) !== 'new') return s;
  const again = s.starts && !s.starts.own; let next = owing(again ? oldStart(s) : s, past); if (again) next = fairStart(next, knows(past, next)).state;
  const all = x => JSON.stringify([x.owed, x.alone, x.court, x.bench, x.starts]); return all(next) === all(s) ? s : next;
}
export const nextStart = s => (hasPast(s) ? newStart(s) : ownStart(s));
// A start that would be fairer, but where nobody knows if the player can play there:
// { on, off, place }, or nothing. And what it is when the coach says yes, or no.
export function proposal(past, s, today) {
  if (!s.starts || s.starts.own || s.alone || pastOf(past, s, today) !== 'new') return null;
  const { state, ask } = fairStart(oldStart(s), knows(past, s)); return state.court.join('\n') === s.court.join('\n') ? ask : null;
}
export const agree = (s, { on, place }) => ({ ...s, starts: { ...s.starts, ok: [...s.starts.ok, [on, place]] } });
export const refuse = (s, { on, place }) => ({ ...s, starts: { ...s.starts, no: [...s.starts.no, [on, place]], quiet: [...s.starts.quiet, on] } });
// Another start than in the coach's own line-up: who starts and did not, who moves to another
// place, and who sits. Nothing for another team.
export function newInStart(s) {
  const none = { on: [], moves: [], off: [] }; if (!s.starts) return none;
  const was = coachStart(s), spots = spotsOf(s), here = was.filter(n => s.names.includes(n)); if (here.length * 2 < was.length) return none;
  const now = s.court.flatMap((name, i) => (name === null ? [] : [{ name, place: spots[i][0], from: was.indexOf(name) }]));
  return { on: now.filter(x => x.from < 0).map(({ name, place }) => [name, place]), moves: now.filter(x => x.from >= 0 && spots[x.from][0] !== x.place).map(({ name, place }) => [name, place]), off: here.filter(n => !s.court.includes(n)) };
}
// Of those who are far behind: who gets more than a fair share in this plan, and so comes
// nearer to the others, who gets about that, and who less. A quarter of a turn is nothing.
export function whoGetsMore(s, names) {
  const { players } = schedule(s), over = name => { const p = players.find(x => x.name === name); return p && p.target !== null ? (p.total - (p.share ?? p.target)) / lengthOf(s) : 0; };
  return { more: names.filter(n => over(n) >= 0.25), same: names.filter(n => Math.abs(over(n)) < 0.25), less: names.filter(n => over(n) <= -0.25) };
}
// The switch: also for a plan that is kept, which then is another one.
export function shareLast(past, { alone, ...s }, today, on) { return withLast(past, owing(on ? s : { ...s, alone: true }, earlier(past, s, today)), today); }

// With a team that goes to the app on the home screen: the last matches, as text.
export function packPast(past, sport) {
  const all = past.matches.filter(m => m.sport === sport).slice(-PAST_ALONG), names = [...new Set(all.flatMap(m => m.players.map(p => p[0])))];
  // The places as one letter each, for every player: "03" is the first and the fourth of them.
  const spots = [...new Set(all.flatMap(m => (m.places ?? []).flat()))].slice(0, 36), short = list => list.filter(x => spots.includes(x)).map(x => spots.indexOf(x).toString(36)).join('');
  return all.length ? btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([1, sport, names, past.open, all.map(m => [m.id, m.day, m.mark, m.players.map(([name, ...more]) => [names.indexOf(name), ...more]), ...(m.places ? [m.places.map(short).join()] : [])]), ...(spots.length ? [spots] : [])])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';
}
export function unpackPast(text) {
  try {
    const raw = atob(String(text).replace(/-/g, '+').replace(/_/g, '/')), [version, sport, names, open, all, spots] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
    return version === 1 ? readPast(writePast({ matches: all.map(([id, day, mark, players, places]) => ({ id, day, sport, mark, players: players.map(([i, ...more]) => [names[i], ...more]), ...(places !== undefined && spots ? { places: places.split(',').map(x => [...x].map(c => spots[parseInt(c, 36)])) } : {}) })), open })) : noPast();
  } catch { return noPast(); }
}
