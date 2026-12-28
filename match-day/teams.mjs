// Match Day: the list of players and the line-up, without the page. Every
// change makes a new state, so that undo only has to keep the old ones.
//
//   { game, formation, text, names, court, bench, periods, minutes, changes, keeperChanges }
//   text   what the coach typed, names  one label for each player, all different
//   court  a label or null for each spot, bench  the others in their order
//   minutes  of one period, changes  in each period
//   second   who is in goal after half-time, when the coach has chosen somebody
//   notes    [{ name, from, to, noDouble }]  who comes late or leaves early, in
//            minutes from the start (to: null is the end), who must not sit twice
//   edits    [{ block, court }]  blocks of the plan the coach has changed: a
//            label or null for each spot; remade  the plan lost its edits
//
// An empty spot on the court means that nobody is left on the bench.
import { possibleChanges, tellApart } from './plan.mjs';

export const MOST = 24, LONGEST = 30, MOST_PERIODS = 4, MOST_MINUTES = 60;

// The places are in the units of the board (src/sports-config.js, the pitch is
// x 130-870, y 60-540), in the own half, attacking to the right, from the back
// to the front and from left to right. The board has 11v11: tests/match-day.mjs
// compares them.
const BACK3 = [['GK', 150, 300], ['LB', 205, 150], ['CB', 190, 300], ['RB', 205, 450]], BACK2 = [['GK', 150, 300], ['LB', 200, 190], ['RB', 200, 410]];
const BACK4 = [['GK', 150, 300], ['LB', 205, 130], ['CB', 190, 245], ['CB', 190, 355], ['RB', 205, 470]];
export const GAMES = {
  '5v5': { sport: 'basketball', time: [4, 8, 1], formations: {
    // On the half court (x 276-724, y 70-530), attacking to the left.
    '': [['PG', 610, 300], ['SG', 530, 130], ['SF', 530, 470], ['PF', 415, 195], ['C', 365, 415]] } },
  '7v7': { sport: 'football', time: [2, 25, 1], formations: {
    '2-3-1': [...BACK2, ['LM', 310, 130], ['CM', 300, 300], ['RM', 310, 470], ['ST', 430, 300]],
    '3-2-1': [...BACK3, ['CM', 310, 210], ['CM', 310, 390], ['ST', 430, 300]],
    '2-2-2': [...BACK2, ['CM', 310, 190], ['CM', 310, 410], ['ST', 425, 220], ['ST', 425, 380]],
    '2-1-2-1': [...BACK2, ['DM', 270, 300], ['LM', 350, 150], ['RM', 350, 450], ['ST', 440, 300]] } },
  '9v9': { sport: 'football', time: [2, 30, 2], formations: {
    '3-2-3': [...BACK3, ['CM', 310, 210], ['CM', 310, 390], ['LW', 420, 130], ['ST', 430, 300], ['RW', 420, 470]],
    '3-3-2': [...BACK3, ['LM', 315, 140], ['CM', 300, 300], ['RM', 315, 460], ['ST', 425, 220], ['ST', 425, 380]],
    '3-4-1': [...BACK3, ['LM', 320, 110], ['CM', 305, 235], ['CM', 305, 365], ['RM', 320, 490], ['ST', 430, 300]],
    '2-4-2': [...BACK2, ['LM', 320, 110], ['CM', 305, 235], ['CM', 305, 365], ['RM', 320, 490], ['ST', 425, 220], ['ST', 425, 380]] } },
  '11v11': { sport: 'football', time: [2, 40, 1], formations: {
    '4-3-3': [...BACK4, ['LM', 320, 190], ['CM', 300, 300], ['RM', 320, 410], ['LW', 420, 125], ['ST', 420, 300], ['RW', 420, 475]],
    '4-4-2': [...BACK4, ['LM', 310, 120], ['CM', 300, 235], ['CM', 300, 365], ['RM', 310, 480], ['ST', 420, 235], ['ST', 420, 365]],
    '4-2-3-1': [...BACK4, ['DM', 270, 240], ['DM', 270, 360], ['LM', 355, 120], ['AM', 350, 300], ['RM', 355, 480], ['ST', 440, 300]],
    '3-5-2': [['GK', 150, 300], ['CB', 200, 170], ['CB', 195, 300], ['CB', 200, 430], ['LWB', 290, 90], ['CM', 300, 200], ['CM', 300, 300], ['CM', 300, 400], ['RWB', 290, 510], ['ST', 420, 235], ['ST', 420, 365]],
    '4-1-4-1': [...BACK4, ['DM', 270, 300], ['LM', 360, 110], ['CM', 360, 230], ['CM', 360, 370], ['RM', 360, 490], ['ST', 440, 300]],
    '5-3-2': [['GK', 150, 300], ['LWB', 220, 80], ['CB', 200, 190], ['CB', 195, 300], ['CB', 200, 410], ['RWB', 220, 520], ['LM', 300, 170], ['CM', 300, 300], ['RM', 300, 430], ['ST', 420, 235], ['ST', 420, 365]] } },
};
// Defence, midfield and attack are in the name of the formation: a wing-back
// belongs to the five of 3-5-2 and to the five of 5-3-2.
export function linesOf({ game, formation }) {
  if (GAMES[game].sport === 'basketball') return ['G', 'G', 'F', 'F', 'F'];
  const rows = formation.split('-').map(Number);
  return ['GK', ...rows.flatMap((k, i) => Array(k).fill(i === 0 ? 'D' : i === rows.length - 1 ? 'A' : 'M'))];
}
export const spotsOf = ({ game, formation }) => GAMES[game].formations[formation];

// Where a spot is on the page, in percent of the drawing: the goal we defend is
// at the bottom, in basketball the basket we attack is at the top. The lines
// stand further apart than on the board, so that every name has room.
export function onPage(game, [pos, x, y]) {
  if (GAMES[game].sport === 'basketball') return { left: (538 - y) / 476 * 100, top: (x - 268) / 464 * 100 };
  return { left: Math.min(91, Math.max(9, (y - 52) / 496 * 100)), top: pos === 'GK' ? 91 : 73 - (x - 190) / 250 * 62 };
}

// Where he stands on the board, in parts of it: on the same grass as on the page,
// which shows the pitch from our goal line to x 700. The board turns the pitch by
// a quarter when it stands upright, and our goal would be at the top: then the
// team is turned half round. In basketball the basket we attack is at the top
// already, and the places are those of the board.
export function onBoard(game, spot, upright) {
  if (GAMES[game].sport === 'basketball') return [spot[1] / 1000, spot[2] / 600];
  const { left, top } = onPage(game, spot), at = [(700 - top * 5.78) / 1000, (52 + left * 4.96) / 600];
  return upright ? at.map(n => 1 - n) : at;
}

// A long name may be as wide as the next player on its height allows, in percent.
export function roomFor(s, i) {
  const all = spotsOf(s).map(spot => onPage(s.game, spot)), me = all[i];
  return Math.min(34, 2 * me.left, 2 * (100 - me.left), ...all.filter(o => o !== me && Math.abs(o.top - me.top) < 17).map(o => Math.abs(o.left - me.left) - 1));
}

// ── The list ─────────────────────────────────────────────────────────────────
// One player on each line, or several with commas between them. A shirt number
// before a name stays with it: "7 Leo", "#7 Leo", "7. Leo", "7, Leo".
export function parseNames(text) {
  let lines = text.split(/\r?\n/).map(l => l.replace(/^[\s•·*–—-]+/, '').trim()).filter(Boolean);
  // "1. Leo", "2. Mia", "3. ...": the numbers of a list, not of shirts.
  if (lines.length > 1 && lines.every((l, i) => new RegExp(`^${i + 1}\\s*[.)]\\s*\\S`).test(l))) lines = lines.map(l => l.replace(/^\d+\s*[.)]\s*/, ''));
  return lines.flatMap(line => {
    const whole = withNumber(line);
    if (/^\d+ [^,;\t]+$/.test(whole) && !/^[\d\s]+$/.test(whole)) return [whole];
    if (/^\d+(\s+\d+)+$/.test(line)) return line.split(/\s+/);          // "4 5 7 10"
    return line.split(/[,;\t]/).map(withNumber);
  }).map(name => name.replace(/\s+/g, ' ').trim().slice(0, LONGEST).trim()).filter(Boolean).slice(0, MOST);
}
const withNumber = part => part.trim().replace(/^#?\s*(\d{1,3})\s*[.):,;\t–-]?\s*(?=\p{L})/u, '$1 ').replace(/^#(?=\d+$)/, '');

// ── The state, and what can be done to it ────────────────────────────────────
export const fresh = () => ({ game: '9v9', formation: '3-2-3', text: '', names: [], court: Array(9).fill(null), bench: [], ...timeOf('9v9'), keeperChanges: false, second: null, notes: [], edits: [], remade: false });
function timeOf(game) { const [periods, minutes, changes] = GAMES[game].time; return { periods, minutes, changes }; }

const seated = s => {
  const bench = [...s.bench], court = s.court.map(name => name ?? bench.shift() ?? null);
  return { ...s, court, bench };
};

// Who was there keeps his place. With as many players as before, a new name in
// the place of an old one is the same player: somebody is typing.
export function setText(s, text) {
  const names = tellApart(parseNames(text)), now = new Set(names), before = new Set(s.names), renamed = new Map();
  if (names.length === s.names.length) s.names.forEach((old, i) => { if (!now.has(old) && !before.has(names[i])) renamed.set(old, names[i]); });
  const keep = name => (now.has(name) ? name : renamed.get(name) ?? null);
  const notes = s.notes.map(x => ({ ...x, name: keep(x.name) })).filter(x => x.name), second = keep(s.second);
  const edits = s.edits.map(x => ({ ...x, court: x.court.map(keep) }));      // still right as long as only names have changed
  const court = s.court.map(keep), bench = s.bench.map(keep).filter(Boolean), placed = new Set([...court, ...bench]);
  return seated({ ...s, text, names, notes, second, edits, court, bench: [...bench, ...names.filter(n => !placed.has(n))] });
}

// Everybody on the court finds a place in the new formation: his position, or one
// in his line, or the nearest that is free. The goalkeeper stays. Where there is
// room for fewer, who is left goes to the bench; where there is room for more,
// the bench comes on.
function moveTo(s, next) {
  const was = spotsOf(s), spots = spotsOf(next), wasLine = linesOf(s), line = linesOf(next), court = spots.map(() => null);
  let left = s.court.map((name, from) => ({ name, from })).filter(x => x.name !== null);
  const rules = [(i, j) => was[i][0] === spots[j][0], (i, j) => wasLine[i] === line[j], (i, j) => spots[j][0] !== 'GK' || !left.some(x => x.from !== i)];
  for (const fits of rules) {
    const pairs = left.flatMap(({ name, from }) => spots.flatMap((to, j) => (court[j] === null && fits(from, j) ? [{ name, j, far: Math.hypot(to[1] - was[from][1], to[2] - was[from][2]) }] : [])));
    for (const { name, j } of pairs.sort((a, b) => a.far - b.far)) if (court[j] === null && !court.includes(name)) court[j] = name;
    left = left.filter(x => !court.includes(x.name));
  }
  return seated({ ...next, court, bench: [...left.map(x => x.name), ...s.bench] });
}

export function setFormation(s, formation) { return formation === s.formation ? s : moveTo(s, { ...s, formation }); }

export function setGame(s, game) {
  if (game === s.game) return s;
  const formation = Object.keys(GAMES[game].formations)[0], size = GAMES[game].formations[formation].length;
  const usual = timeOf(s.game), untouched = Object.keys(usual).every(k => usual[k] === s[k]);      // a time the coach has set stays
  const next = { ...s, ...(untouched ? timeOf(game) : {}), game, formation };
  if (GAMES[game].sport === GAMES[s.game].sport) return moveTo(s, next);
  const everybody = [...s.court.filter(Boolean), ...s.bench];
  return { ...next, court: Array.from({ length: size }, (_, i) => everybody[i] ?? null), bench: everybody.slice(size) };
}

// Without a time that divides well, the nearest smaller number of changes.
export function setTime(s, part) {
  const next = { ...s, ...part }, whole = (n, most) => Math.min(most, Math.max(1, Math.round(n) || 1));
  next.periods = whole(next.periods, MOST_PERIODS); next.minutes = whole(next.minutes, MOST_MINUTES);
  next.changes = possibleChanges(next.periods, next.minutes).filter(c => c <= next.changes).at(-1);
  return next;
}
// A goalkeeper, and a half-time to change at.
export const canChangeKeeper = s => GAMES[s.game].sport === 'football' && s.periods % 2 === 0;

// Two places change what they hold: { court: 3 } and { bench: 0 }.
export function swap(s, a, b) {
  const next = { ...s, court: [...s.court], bench: [...s.bench] };
  const list = at => ('court' in at ? [next.court, at.court] : [next.bench, at.bench]), [la, i] = list(a), [lb, j] = list(b);
  [la[i], lb[j]] = [lb[j], la[i]];
  return next;
}

export const noteOf = (s, name) => s.notes.find(x => x.name === name) ?? { name, from: 0, to: null, noDouble: false };
export function setNote(s, name, part) {
  const note = { ...noteOf(s, name), ...part }, others = s.notes.filter(x => x.name !== name);
  return { ...s, notes: note.from || note.to !== null || note.noDouble ? [...others, note] : others };
}

// What comes back from the device: may be old, or not ours. What is new since
// then is added first.
export const complete = s => ({ second: null, notes: [], edits: [], remade: false, ...s });
export function isState(s) {
  const text = x => typeof x === 'string';
  if (!s || !GAMES[s.game]?.formations[s.formation] || !text(s.text) || ![s.names, s.court, s.bench].every(Array.isArray)) return false;
  const whole = (n, most) => Number.isInteger(n) && n >= 1 && n <= most;
  if (!whole(s.periods, MOST_PERIODS) || !whole(s.minutes, MOST_MINUTES) || !possibleChanges(s.periods, s.minutes).includes(s.changes) || typeof s.keeperChanges !== 'boolean') return false;
  const ours = n => n === null || s.names.includes(n), minute = m => Number.isInteger(m * 2) && m >= 0, blocks = s.periods * (s.changes + 1);
  if (!Array.isArray(s.notes) || !Array.isArray(s.edits) || typeof s.remade !== 'boolean' || !ours(s.second)) return false;
  if (!s.notes.every(x => x && s.names.includes(x.name) && minute(x.from) && (x.to === null || minute(x.to)) && typeof x.noDouble === 'boolean')) return false;
  if (!s.edits.every(x => x && Number.isInteger(x.block) && x.block > 0 && x.block < blocks && Array.isArray(x.court) && x.court.length === s.court.length && x.court.every(ours))) return false;
  const placed = [...s.court.filter(n => n !== null), ...s.bench];
  return s.court.length === spotsOf(s).length && placed.every(text) && [...placed].sort().join('\n') === [...s.names].sort().join('\n')
    && new Set(placed).size === placed.length && !(s.court.includes(null) && s.bench.length);
}
