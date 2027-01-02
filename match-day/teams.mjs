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
//   starts   { base, renamed, ok, no, quiet, own }  only in a plan after other matches: the
//            coach's own line-up, and the places [name, place] he has said yes or no to;
//            quiet: who is not asked about again in this match
//   before   true for a plan from the time before its sport kept two lines apart (see
//            SPORTS): it stays as it is until the coach changes something
//
// An empty spot on the court means that nobody is left on the bench, or nobody who
// is trained for it: see front.
import { possibleChanges, tellApart } from './plan.mjs';

export const MOST = 24, LONGEST = 30, MOST_PERIODS = 4, MOST_MINUTES = 60;

// What a sport has of its own, so that nothing else asks for its name:
//   court   the drawing in src/court-svgs.js; a play for the board opens on it
//   view    the part of it that is shown: how wide and high it is, and what is at
//           the left (y) and at the top (x). spread: from the last line to the
//           first (x), and rows: how far down the goalkeeper, the last line and
//           the first stand here, in percent; further apart than on the board.
//           close: men further apart in height than this have no need to share the
//           width for their names (17 when it is not there).
//           Without spread the whole court is shown, and the places are what they are
//   keeper  the first spot is in goal: he stays there, and his minutes count
//           apart. The letters GK alone do not say it: in netball they are a player
//   down    the clock runs down in each period; else the minutes of the match go up
//   step    of the buttons beside the minutes
//   first   the game to begin with
//   sets    the match is played in sets and not by the clock: `periods` are the
//           sets there can be, 3 or 5, a set counts as 1 in `minutes`, and
//           `changes` is 1 when pairs change in the middle of each set. allSets is
//           there and true when all are played, liberos when there is one or two.
//           For the rotations, when there are some: setters, relieved (for whom the
//           libero comes in) and servedFor, all [names]; bySetter and rotations: true
//   units   whole lines change on the go: see lines.mjs. 'always', or as a 'choice'
//   front   what each of the first spots is in the front row: only for players whom
//           the coach has ticked for it. The state has then trained: [names] when
//           there are some, onlyProp and onlyHooker: [names] for those of them who
//           are not both, and uncontested: true when anybody may stand there
//   apart   two lines far from each other, by the letters of the game: who starts in one
//           does not go to the other, as long as a plan as fair exists
//   time    what is shared there, when it is not called time
export const SPORTS = {
  basketball: { name: 'Basketball', court: 'basketball_half', view: null, keeper: false, down: true, step: 1, first: '5v5' },
  football: { name: 'Football / Soccer', court: 'football_full', view: { width: 496, height: 578, left: 52, top: 700, spread: [190, 440], rows: [91, 73, 11] }, keeper: true, down: false, step: 5, first: '9v9' },
  futsal: { name: 'Futsal', court: 'futsal', view: { width: 446, height: 520, left: 77, top: 582, spread: [180, 415], rows: [88.5, 71, 11] }, keeper: true, down: false, step: 5, first: 'futsal' },
  handball: { name: 'Handball', court: 'handball', view: { width: 446, height: 520, left: 77, top: 582, spread: [200, 400], rows: [88.5, 71, 11] }, keeper: true, down: false, step: 5, first: 'handball' },
  netball: { name: 'Netball', court: 'netball', view: { width: 446, height: 876, left: 77, top: 938 }, keeper: false, down: true, step: 1, apart: ['D', 'A'], first: 'netball' },
  field_hockey: { name: 'Field hockey', court: 'field_hockey', view: { width: 496, height: 578, left: 52, top: 671, spread: [160, 430], rows: [88.5, 71, 11] }, keeper: true, down: false, step: 5, first: 'hockey_11v11' },
  lacrosse: { name: 'Men’s lacrosse', court: 'lacrosse', view: { width: 480, height: 876, left: 60, top: 938 }, keeper: true, down: true, step: 1, first: 'lacrosse' },
  water_polo: { name: 'Water polo', court: 'water_polo', view: { width: 446, height: 520, left: 77, top: 652, spread: [200, 380], rows: [88.5, 71, 11] }, keeper: true, down: true, step: 1, first: 'water_polo' },
  floorball: { name: 'Floorball', court: 'floorball', view: { width: 446, height: 520, left: 77, top: 582, spread: [240, 360], rows: [88.5, 71, 11] }, keeper: true, down: false, step: 5, units: 'choice', first: 'floorball' },
  volleyball: { name: 'Volleyball', court: 'volleyball', view: { width: 446, height: 458, left: 77, top: 520 }, keeper: false, down: false, step: 1, sets: true, first: 'volleyball' },
  ice_hockey: { name: 'Ice hockey', court: 'ice_hockey', view: { width: 446, height: 520, left: 77, top: 582, spread: [220, 380], rows: [88.5, 71, 11] }, keeper: true, down: true, step: 1, units: 'always', time: 'ice', first: 'ice_hockey' },
  rugby_union: { name: 'Rugby union', court: 'rugby_union', view: { width: 446, height: 600, left: 77, top: 640, spread: [98, 428], rows: [0, 90, 9], close: 14.3 }, keeper: false, down: false, step: 5, front: ['prop', 'hooker', 'prop'], first: 'rugby_15' },
};
export const sportOf = s => SPORTS[GAMES[s.game].sport];

// The places are in the units of the board (src/sports-config.js, the pitch is
// x 130-870, y 60-540), in the own half, attacking to the right, from the back
// to the front and from left to right. Where the board has the same formation,
// tests/match-day.mjs compares them.
//   title  how the sheet calls it, play  the board when it has another name; size  the words on its button, when the sport
//   has more than one; lines  for the plan, when no formation says them
// Links are out there: new games and formations go to the end.
const BACK3 = [['GK', 150, 300], ['LB', 205, 150], ['CB', 190, 300], ['RB', 205, 450]], BACK2 = [['GK', 150, 300], ['LB', 200, 190], ['RB', 200, 410]];
const BACK4 = [['GK', 150, 300], ['LB', 205, 130], ['CB', 190, 245], ['CB', 190, 355], ['RB', 205, 470]];
const HOCKEY4 = [['GK', 115, 300], ['LB', 195, 120], ['CB', 180, 240], ['CB', 180, 360], ['RB', 195, 480]];
export const GAMES = {
  '5v5': { sport: 'basketball', title: 'Basketball', play: 'Basketball 5v5', lines: ['G', 'G', 'F', 'F', 'F'], time: [4, 8, 1], formations: {
    // On the half court (x 276-724, y 70-530), attacking to the left.
    '': [['PG', 610, 300], ['SG', 530, 130], ['SF', 530, 470], ['PF', 415, 195], ['C', 365, 415]] } },
  '7v7': { sport: 'football', title: '7v7', size: '7v7', time: [2, 25, 1], formations: {
    '2-3-1': [...BACK2, ['LM', 310, 130], ['CM', 300, 300], ['RM', 310, 470], ['ST', 430, 300]],
    '3-2-1': [...BACK3, ['CM', 310, 210], ['CM', 310, 390], ['ST', 430, 300]],
    '2-2-2': [...BACK2, ['CM', 310, 190], ['CM', 310, 410], ['ST', 425, 220], ['ST', 425, 380]],
    '2-1-2-1': [...BACK2, ['DM', 270, 300], ['LM', 350, 150], ['RM', 350, 450], ['ST', 440, 300]] } },
  '9v9': { sport: 'football', title: '9v9', size: '9v9', time: [2, 30, 2], formations: {
    '3-2-3': [...BACK3, ['CM', 310, 210], ['CM', 310, 390], ['LW', 420, 130], ['ST', 430, 300], ['RW', 420, 470]],
    '3-3-2': [...BACK3, ['LM', 315, 140], ['CM', 300, 300], ['RM', 315, 460], ['ST', 425, 220], ['ST', 425, 380]],
    '3-4-1': [...BACK3, ['LM', 320, 110], ['CM', 305, 235], ['CM', 305, 365], ['RM', 320, 490], ['ST', 430, 300]],
    '2-4-2': [...BACK2, ['LM', 320, 110], ['CM', 305, 235], ['CM', 305, 365], ['RM', 320, 490], ['ST', 425, 220], ['ST', 425, 380]] } },
  '11v11': { sport: 'football', title: '11v11', size: '11v11', time: [2, 40, 1], formations: {
    '4-3-3': [...BACK4, ['LM', 320, 190], ['CM', 300, 300], ['RM', 320, 410], ['LW', 420, 125], ['ST', 420, 300], ['RW', 420, 475]],
    '4-4-2': [...BACK4, ['LM', 310, 120], ['CM', 300, 235], ['CM', 300, 365], ['RM', 310, 480], ['ST', 420, 235], ['ST', 420, 365]],
    '4-2-3-1': [...BACK4, ['DM', 270, 240], ['DM', 270, 360], ['LM', 355, 120], ['AM', 350, 300], ['RM', 355, 480], ['ST', 440, 300]],
    '3-5-2': [['GK', 150, 300], ['CB', 200, 170], ['CB', 195, 300], ['CB', 200, 430], ['LWB', 290, 90], ['CM', 300, 200], ['CM', 300, 300], ['CM', 300, 400], ['RWB', 290, 510], ['ST', 420, 235], ['ST', 420, 365]],
    '4-1-4-1': [...BACK4, ['DM', 270, 300], ['LM', 360, 110], ['CM', 360, 230], ['CM', 360, 370], ['RM', 360, 490], ['ST', 440, 300]],
    '5-3-2': [['GK', 150, 300], ['LWB', 220, 80], ['CB', 200, 190], ['CB', 195, 300], ['CB', 200, 410], ['RWB', 220, 520], ['LM', 300, 170], ['CM', 300, 300], ['RM', 300, 430], ['ST', 420, 235], ['ST', 420, 365]] } },
  football_5v5: { sport: 'football', title: 'Football 5v5', size: '5v5', time: [2, 20, 1], formations: {
    '1-2-1': [['GK', 150, 300], ['CB', 200, 300], ['LM', 315, 150], ['RM', 315, 450], ['ST', 430, 300]],
    '2-2': [...BACK2, ['ST', 420, 190], ['ST', 420, 410]],
    '2-1-1': [...BACK2, ['CM', 310, 300], ['ST', 430, 300]] } },
  futsal: { sport: 'futsal', title: 'Futsal', time: [2, 20, 3], formations: {
    '1-2-1': [['GK', 90, 300], ['FX', 200, 300], ['AL', 310, 165], ['AR', 310, 435], ['PI', 415, 300]],
    '2-2': [['GK', 90, 300], ['FL', 200, 210], ['FR', 200, 390], ['AL', 360, 210], ['AR', 360, 390]],
    '1-3': [['GK', 90, 300], ['FX', 180, 300], ['AL', 280, 150], ['PI', 320, 300], ['AR', 280, 450]],
    '3-1': [['GK', 90, 300], ['AL', 240, 140], ['FX', 195, 300], ['AR', 240, 460], ['PI', 405, 300]] } },
  // The backs behind, the wings and the pivot in front.
  handball: { sport: 'handball', title: 'Handball', lines: ['GK', 'B', 'B', 'B', 'W', 'P', 'W'], time: [2, 25, 1], formations: {
    '': [['GK', 90, 300], ['LB', 270, 165], ['CB', 250, 300], ['RB', 270, 435], ['LW', 370, 118], ['PV', 390, 300], ['RW', 370, 482]] } },
  // Each in the part of the court where she may be.
  netball: { sport: 'netball', title: 'Netball', lines: ['D', 'D', 'M', 'M', 'M', 'A', 'A'], time: [4, 10, 0], formations: {
    '': [['GK', 128, 300], ['GD', 228, 420], ['WD', 325, 190], ['C', 500, 300], ['WA', 675, 410], ['GA', 775, 180], ['GS', 868, 300]] } },
  hockey_11v11: { sport: 'field_hockey', title: 'Field hockey 11v11', size: '11v11', time: [2, 30, 2], formations: {
    '4-3-3': [...HOCKEY4, ['LM', 300, 170], ['CM', 300, 300], ['RM', 300, 430], ['LF', 410, 130], ['CF', 410, 300], ['RF', 410, 470]],
    '4-4-2': [...HOCKEY4, ['LM', 300, 120], ['CM', 300, 230], ['CM', 300, 370], ['RM', 300, 480], ['ST', 400, 230], ['ST', 400, 370]],
    '3-4-3': [['GK', 115, 300], ['CB', 180, 170], ['CB', 180, 300], ['CB', 180, 430], ['LWB', 265, 90], ['LM', 300, 210], ['RM', 300, 390], ['RWB', 265, 510], ['LF', 400, 120], ['CF', 400, 300], ['RF', 400, 480]],
    '3-3-3-1': [['GK', 115, 300], ['CB', 160, 168], ['CB', 160, 300], ['CB', 160, 432], ['LM', 260, 132], ['CM', 260, 300], ['RM', 260, 468], ['LF', 350, 168], ['CF', 350, 300], ['RF', 350, 432], ['ST', 430, 300]] } },
  hockey_7v7: { sport: 'field_hockey', title: 'Field hockey 7v7', size: '7v7', time: [2, 15, 2], formations: {
    '2-3-1': [['GK', 115, 300], ['LB', 185, 190], ['RB', 185, 410], ['LM', 300, 130], ['CM', 290, 300], ['RM', 300, 470], ['CF', 420, 300]],
    '3-2-1': [['GK', 115, 300], ['LB', 190, 140], ['CB', 180, 300], ['RB', 190, 460], ['CM', 300, 210], ['CM', 300, 390], ['CF', 420, 300]],
    '2-2-2': [['GK', 115, 300], ['LB', 185, 190], ['RB', 185, 410], ['CM', 300, 190], ['CM', 300, 410], ['ST', 415, 220], ['ST', 415, 380]] } },
  lacrosse: { sport: 'lacrosse', title: 'Lacrosse', lines: ['GK', 'D', 'D', 'D', 'M', 'M', 'M', 'A', 'A', 'A'], time: [4, 10, 1], formations: {
    '': [['GK', 172, 300], ['D', 310, 150], ['D', 325, 300], ['D', 310, 450], ['M', 470, 130], ['M', 485, 300], ['M', 470, 470], ['A', 770, 160], ['A', 680, 300], ['A', 770, 440]] } },
  water_polo: { sport: 'water_polo', title: 'Water polo', lines: ['GK', 'D', 'D', 'D', 'A', 'A', 'A'], time: [4, 6, 1], formations: {
    '': [['GK', 170, 300], ['L1', 200, 132], ['C', 220, 300], ['R1', 200, 468], ['L2', 320, 168], ['CF', 380, 300], ['R2', 320, 432]] } },
  floorball: { sport: 'floorball', title: 'Floorball', lines: ['GK', 'D', 'D', 'A', 'A', 'A'], time: [3, 15, 2], formations: {
    '': [['GK', 156, 300], ['LD', 240, 170], ['RD', 240, 430], ['LW', 360, 170], ['C', 300, 300], ['RW', 360, 430]] } },
  // In the order in which they serve.
  volleyball: { sport: 'volleyball', title: 'Volleyball', size: '6v6', libero: true, lines: Array(6).fill('P'), time: [3, 1, 0], formations: {
    '': [['P1', 180, 450], ['P2', 420, 450], ['P3', 420, 300], ['P4', 420, 150], ['P5', 180, 150], ['P6', 160, 300]] } },
  volleyball_4v4: { sport: 'volleyball', title: 'Volleyball 4v4', size: '4v4', lines: Array(4).fill('P'), time: [3, 1, 0], formations: {
    Diamond: [['P1', 170, 300], ['P2', 390, 450], ['P3', 420, 300], ['P4', 390, 150]],
    Square: [['P1', 190, 420], ['P2', 410, 420], ['P3', 410, 180], ['P4', 190, 180]] } },
  ice_hockey: { sport: 'ice_hockey', title: 'Ice hockey', lines: ['GK', 'D', 'D', 'A', 'A', 'A'], time: [3, 15, 0], formations: {
    '': [['GK', 150, 300], ['LD', 220, 180], ['RD', 220, 420], ['LW', 380, 150], ['C', 320, 300], ['RW', 380, 450]] } },
  // The numbers are the places. Those of 15 are near the ones of the board.
  rugby_15: { sport: 'rugby_union', title: 'Rugby union', size: '15s', lines: [...'RHR', ...Array(5).fill('P'), ...Array(7).fill('B')], time: [2, 25, 1], formations: {
    '': [['1', 428, 170], ['2', 428, 300], ['3', 428, 430], ['4', 369, 240], ['5', 369, 360], ['6', 310, 180], ['7', 310, 420], ['8', 310, 300], ['9', 251, 243], ['10', 212, 340], ['11', 132, 125], ['12', 191, 428], ['13', 191, 195], ['14', 132, 475], ['15', 98, 300]] } },
  rugby_10: { sport: 'rugby_union', title: 'Rugby tens', size: '10s', lines: [...'RHR', ...Array(2).fill('P'), ...Array(5).fill('B')], time: [2, 10, 1], formations: {
    '': [['1', 428, 170], ['2', 428, 300], ['3', 428, 430], ['4', 369, 235], ['5', 369, 365], ['6', 300, 240], ['7', 240, 335], ['8', 180, 430], ['9', 175, 170], ['10', 98, 300]] } },
  rugby_7: { sport: 'rugby_union', title: 'Rugby sevens', size: '7s', lines: [...'RHR', ...Array(4).fill('B')], time: [2, 7, 1], formations: {
    '': [['1', 428, 170], ['2', 428, 300], ['3', 428, 430], ['4', 340, 240], ['5', 270, 340], ['6', 200, 440], ['7', 180, 170]] } },
};
// Defence, midfield and attack are in the name of the formation: a wing-back
// belongs to the five of 3-5-2 and to the five of 5-3-2.
export function linesOf({ game, formation }) {
  if (GAMES[game].lines) return GAMES[game].lines;
  const rows = formation.split('-').map(Number);
  return ['GK', ...rows.flatMap((k, i) => Array(k).fill(i === 0 ? 'D' : i === rows.length - 1 ? 'A' : 'M'))];
}
// "9v9, 3-2-3", "Netball".
export const titleOf = ({ game, formation }) => [GAMES[game].title, formation].filter(Boolean).join(', ');
export const spotsOf = ({ game, formation }) => GAMES[game].formations[formation];

// Where a spot is on the page, in percent of the drawing: the goal we defend is
// at the bottom, in basketball the basket we attack is at the top. The lines
// stand further apart than on the board, so that every name has room.
export function onPage(game, spot) {
  const { view, keeper } = SPORTS[GAMES[game].sport], [, x, y] = spot;
  if (!view) return { left: (538 - y) / 476 * 100, top: (x - 268) / 464 * 100 };
  const { width, height, left, top, spread, rows } = view, inGoal = keeper && spot[0] === 'GK';
  return { left: Math.min(91, Math.max(9, (y - left) / width * 100)), top: !spread ? (top - x) / height * 100 : inGoal ? rows[0] : rows[1] - (x - spread[0]) / (spread[1] - spread[0]) * (rows[1] - rows[2]) };
}

// Where he stands on the board, in parts of it: on the same grass as on the page.
// The board turns the pitch by
// a quarter when it stands upright, and our goal would be at the top: then the
// team is turned half round. In basketball the basket we attack is at the top
// already, and the places are those of the board.
export function onBoard(game, spot, upright) {
  const { view } = SPORTS[GAMES[game].sport];
  if (!view) return [spot[1] / 1000, spot[2] / 600];
  const { left, top } = onPage(game, spot), at = [(view.top - top * (view.height / 100)) / 1000, (view.left + left * (view.width / 100)) / 600];
  return upright ? at.map(n => 1 - n) : at;
}

// A long name may be as wide as the next player on its height allows, in percent.
export function roomFor(s, i) {
  const all = spotsOf(s).map(spot => onPage(s.game, spot)), me = all[i], close = sportOf(s).view?.close ?? 17;
  return Math.min(34, 2 * me.left, 2 * (100 - me.left), ...all.filter(o => o !== me && Math.abs(o.top - me.top) < close).map(o => Math.abs(o.left - me.left) - 1));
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
// How many changes a period or a set can have, and if a match can be played like this.
export const changesFor = s => (sportOf(s).sets ? [0, 1] : possibleChanges(s.periods, s.minutes));
export function isTime(s) {
  const whole = (n, most) => Number.isInteger(n) && n >= 1 && n <= most;
  return (sportOf(s).sets ? [3, 5].includes(s.periods) && s.minutes === 1 : whole(s.periods, MOST_PERIODS) && whole(s.minutes, MOST_MINUTES)) && changesFor(s).includes(s.changes);
}
function timeOf(game) { const [periods, minutes, changes] = GAMES[game].time; return { periods, minutes, changes }; }

// ── The coach's own line-up, for matches after the first ─────────────────────
// A match may start with other players than the coach has chosen: who is behind from the
// last matches, or who stands in for somebody who is missing. `starts.base` is the last
// line-up he made himself, with those who are not there today; every match begins from it.
// A name that is being corrected is in `renamed`, so that one deleted letter by letter is
// still known. With `own` he has changed this line-up: nobody is moved in it any more.
const baseFrom = s => ({ court: [...s.court], bench: [...s.bench], ...(isTyped(s) ? { typed: true } : {}) });
function baseOf(s) { const now = new Map(s.starts.renamed), name = n => now.get(n) ?? n, { court, bench, ...more } = s.starts.base; return { ...more, court: court.map(name), bench: bench.map(name) }; }
export const coachStart = s => baseOf(s).court;
// The line-up of this base with the players who are there; who is missing is replaced from the bench.
export function oldStart(s) {
  if (!s.starts) return s;
  const base = baseOf(s); if (base.typed) return asTyped(s);
  const court = base.court.map(n => (s.names.includes(n) ? n : null)), bench = base.bench.filter(n => s.names.includes(n));
  return seated({ ...s, court, bench: [...bench, ...s.names.filter(n => !court.includes(n) && !bench.includes(n))] });
}
export const ownStart = ({ starts, ...s }) => s;
// The next match: from the coach's own line-up again. With less than half of its players it is another team.
export function newStart(s) {
  let base = s.starts ? baseOf(s) : baseFrom(s); if (base.court.filter(n => s.names.includes(n)).length * 2 < base.court.length) base = baseFrom(s);
  return oldStart({ ...s, starts: { base, renamed: [], ok: s.starts?.ok ?? [], no: s.starts?.no ?? [], quiet: [] } });
}
// What the coach does to the line-up stays. Who was moved for this match only, and whom he
// did not touch, goes back to his place in the next one.
export function madeOwn(s, next) {
  if (!s.starts) return next;
  const base = baseOf(s), all = [...base.court, ...base.bench, ...s.names].filter(Boolean), at = (court, n) => court.indexOf(n), moved = all.filter(n => at(s.court, n) !== at(next.court, n));
  const alone = moved.every(n => s.names.includes(n) && at(base.court, n) === at(s.court, n)) && next.court.every((n, i) => n === s.court[i] || base.court[i] === s.court[i]);
  const court = alone ? base.court.map((n, i) => (next.court[i] === s.court[i] ? n : next.court[i])) : next.court;
  return { ...next, starts: { ...s.starts, base: { court: [...court], bench: [...new Set([...(alone ? [] : next.bench), ...all])].filter(n => !court.includes(n)) }, renamed: [], own: true } };
}
// The same change for the line-up of today and for his own.
function inBoth(s, change) {
  if (!s.starts) return change(s);
  const base = baseOf(s), { court, bench } = change({ ...ownStart(s), names: [...base.court.filter(Boolean), ...base.bench], court: base.court, bench: base.bench, notes: [], edits: [] });
  const next = { ...change(ownStart(s)), starts: { ...s.starts, renamed: [], base: { ...(base.typed ? { typed: true } : {}), court, bench } } };
  return s.starts.own ? next : oldStart(next);
}

// Empty places are filled from the bench; in the front row only by who may stand there.
export const seated = s => ({ ...s, ...arranged(s, s.court, s.bench) });

// ── The front row ────────────────────────────────────────────────────────────
// A tick is always the coach's own: nothing here sets one. Without enough players
// who have it, places in the front row stay empty. With one tick for all three
// places, as in the first version, a player is both.
const ROLES = ['prop', 'hooker'], ONLY = { prop: 'onlyProp', hooker: 'onlyHooker' };
export const trainedOf = s => s.trained ?? [];
export const rolesOf = (s, name) => (trainedOf(s).includes(name) ? ROLES.filter(r => !ROLES.some(o => o !== r && s[ONLY[o]]?.includes(name))) : []);
export const frontOf = s => (s.uncontested ? 0 : sportOf(s).front?.length ?? 0);
const mayStand = (s, name, i) => rolesOf(s, name).includes(sportOf(s).front[i]);
const emptyIn = (s, court) => court.slice(0, frontOf(s)).filter(name => name === null).length;
// As many places of the front row as possible are filled, and as few players as
// possible move: who is there stays, then somebody comes from the bench, then from
// another place. Who has to leave the front row waits as the first of the bench.
export function arranged(s, court, bench) {
  const front = frontOf(s), all = [...court, ...bench], cost = (at, i) => (at === i ? 0 : at < front ? 1 : at < court.length ? 100 : 10) + at / 1000;
  // For each place the three who would cost least: two of them can be needed elsewhere.
  const could = court.slice(0, front).map((_, i) => all.map((name, at) => ({ name, at, cost: cost(at, i) })).filter(x => x.name !== null && mayStand(s, x.name, i)).sort((x, y) => x.cost - y.cost).slice(0, front));
  let best = { sum: Infinity };
  (function choose(row, sum) {
    if (sum >= best.sum) return;
    if (row.length === front) { best = { row, sum }; return; }
    for (const x of could[row.length]) if (!row.includes(x.name)) choose([...row, x.name], sum + x.cost);
    choose([...row, null], sum + 1e4);
  })([], 0);
  const { row } = best, out = court.slice(0, front).filter(name => name !== null && !row.includes(name)), wait = [...out, ...bench].filter(name => !row.includes(name));
  return { court: [...row, ...court.slice(front).map(name => (name === null || row.includes(name) ? wait.shift() ?? null : name))], bench: wait };
}
// With uncontested scrums anybody may stand in front, but who has a tick does so first.
// Only players who are on the pitch anyway change places, so the minutes stay the same.
// before: the block before this one, to move as few as possible. In a line-up
// of the coach's own, two who still stand where he has put them stay there.
export function ticksFirst(s, court, before = null) {
  if (!s.uncontested || !trainedOf(s).length) return court;
  const front = sportOf(s).front.length, his = !!before && !isTyped(s), own = i => his && court[i] !== null && court[i] === s.court[i];
  const could = court.slice(0, front).map((_, i) => court.map((name, at) => ({ name, cost: name === (before ?? court)[i] ? 0 : at === i ? 1 : at < front ? 2 : 3, at })).filter(x => x.name !== null && mayStand(s, x.name, i) && !(x.at !== i && own(i) && own(x.at))));
  let best = { sum: Infinity };
  (function choose(row, sum) {
    if (sum >= best.sum) return;
    if (row.length === front) { best = { row, sum }; return; }
    for (const x of could[row.length]) if (!row.includes(x.name)) choose([...row, x.name], sum + x.cost + x.at / 1000);
    choose([...row, null], sum + 1e3);
  })([], 0);
  // The others keep the place they have, or had before; who lost it takes a free one.
  const out = court.map((_, i) => best.row[i] ?? null), left = () => court.filter(name => name !== null && !out.includes(name));
  for (const list of [court, before ?? []]) for (const name of left()) { const i = list.indexOf(name); if (i >= 0 && out[i] === null) out[i] = name; }
  const rest = left();
  return out.map(name => name ?? rest.shift() ?? null);
}
// As long as the coach has moved nobody, name n stands at shirt n: the line-up is made
// from the list again. Once it is his own, only what must change does.
function asTyped(s) { const size = spotsOf(s).length, { court, bench } = arranged(s, Array.from({ length: size }, (_, i) => s.names[i] ?? null), s.names.slice(size)); return { ...s, court: ticksFirst(s, court), bench }; }
const isTyped = s => { const { court, bench } = asTyped(s); return !!sportOf(s).front && JSON.stringify([court, bench]) === JSON.stringify([s.court, s.bench]); };
const remade = (before, next) => (isTyped(before) ? asTyped(next) : seated(next));
// Why a line-up is not possible, in words, or nothing.
export function refusal(s, court, bench) {
  const wrong = court.findIndex((name, i) => i < frontOf(s) && name !== null && !mayStand(s, name, i));
  if (wrong >= 0) return `Not possible: ${court[wrong]} has no tick as ${sportOf(s).front[wrong]}.`;
  if (!emptyIn(s, court)) return '';
  const better = arranged(s, court, bench).court.slice(0, frontOf(s));
  return emptyIn(s, better) < emptyIn(s, court) ? `Not possible: ${better.find(name => name !== null && !court.slice(0, frontOf(s)).includes(name))} is needed in the front row.` : '';
}
function withRoles({ trained, onlyProp, onlyHooker, ...s }, roles) {
  const is = s.names.map(name => [name, roles(name).join()]).filter(([, r]) => r), list = (key, all) => (all.length ? { [key]: all.map(([name]) => name) } : {});
  return { ...s, ...list('trained', is), ...Object.assign({}, ...ROLES.map(r => list(ONLY[r], is.filter(x => x[1] === r)))) };
}
export const setTick = (s, name, role, yes) => remade(s, withRoles(s, n => ROLES.filter(r => (n === name && r === role ? yes : rolesOf(s, n).includes(r)))));
export function setUncontested(s, yes) { const { uncontested, ...rest } = s; return remade(s, yes ? { ...rest, uncontested: true } : rest); }
// After a change of the list a tick stays only with the same name. Not with a name
// that was corrected, and not where the number of players with that name is another
// one: then it could be somebody else.
function rolesStill(s, names) {
  const plain = n => n.replace(/ \(\d+\)$/, ''), many = (all, n) => all.filter(x => plain(x) === plain(n)).length;
  return n => (many(names, n) === many(s.names, n) ? rolesOf(s, n) : []);
}

// Who was there keeps his place. With as many players as before, a new name in
// the place of an old one is the same player: somebody is typing.
export function setText(s, text) {
  if (!s.starts?.own) s = oldStart(s); const was = s, names = tellApart(parseNames(text)), now = new Set(names), before = new Set(s.names), renamed = new Map();
  if (names.length === s.names.length) s.names.forEach((old, i) => { if (!now.has(old) && !before.has(names[i])) renamed.set(old, names[i]); });
  const keep = name => (now.has(name) ? name : renamed.get(name) ?? null);
  const notes = s.notes.map(x => ({ ...x, name: keep(x.name) })).filter(x => x.name), second = keep(s.second), liberos = liberosOf(s).map(keep).filter(Boolean);
  const edits = s.edits.map(x => ({ ...x, court: x.court.map(keep) }));      // still right as long as only names have changed
  const court = s.court.map(keep), bench = s.bench.map(keep).filter(Boolean), placed = new Set([...court, ...bench, ...liberos]);
  if (s.units) s = { ...s, units: { ...s.units, own: s.units.own.map(x => ({ ...x, order: x.order.map(keep) })) } };
  if (s.starts) {
    const { base } = s.starts, old = new Map(s.starts.renamed), known = [...base.court, ...base.bench], corrected = known.filter(Boolean).map(n => [n, keep(old.get(n) ?? n)]).filter(([n, is]) => is && is !== n && !known.includes(is)), still = list => list.map(([name, place]) => [renamed.get(name) ?? name, place]);
    s = { ...s, starts: { ...s.starts, renamed: corrected, ok: still(s.starts.ok), no: still(s.starts.no), quiet: s.starts.quiet.map(n => renamed.get(n) ?? n) } };
  }
  const turns = Object.fromEntries(Object.entries(rotatedBy(s)).map(([key, list]) => [key, list.map(keep).filter(Boolean)]));
  const next = remade(was, { ...withRoles(withTurns({ ...withLiberos(s, liberos), names }, turns), rolesStill(s, names)), text, notes, second, edits, court, bench: [...bench, ...names.filter(n => !placed.has(n))] });
  return s.starts?.own ? next : oldStart(next);
}

// In volleyball one or two may be the libero: neither on the court nor on the bench,
// and outside the fair share. A team without one does not know the word.
export const liberosOf = s => s.liberos ?? [];
function withLiberos({ liberos, ...s }, now) { return now.length ? { ...s, liberos: now } : s; }
// Who sets, for whom the libero comes in, and for whom of them the libero serves. The
// same names count in every set; in one with two setters it is the first of the list.
const TURNS = ['setters', 'relieved', 'servedFor'], TURN_WISHES = ['bySetter', 'rotations'];
export const rotatedBy = s => Object.fromEntries(TURNS.map(key => [key, s[key] ?? []]));
export function withTurns(s, part) {
  const now = { ...rotatedBy(s), ...part }, next = { ...s }, free = name => s.names.includes(name) && !liberosOf(s).includes(name), wish = key => part[key] ?? s[key];
  now.setters = now.setters.filter(free); now.relieved = liberosOf(s).length ? now.relieved.filter(free) : []; now.servedFor = now.servedFor.filter(name => now.relieved.includes(name));
  for (const key of [...TURNS, ...TURN_WISHES]) delete next[key];
  return { ...next, ...Object.fromEntries(TURNS.filter(key => now[key].length).map(key => [key, now[key]])), ...Object.fromEntries(TURN_WISHES.filter(wish).map(key => [key, true])) };
}
// In a set with these six: this one, or nobody of them.
export function chooseFor(s, key, six, name) { return withTurns(s, { [key]: name === null ? rotatedBy(s)[key].filter(n => !six.includes(n)) : [name, ...rotatedBy(s)[key].filter(n => n !== name)] }); }
function areTurns(s) {
  const names = (list, from) => list === undefined || (Array.isArray(list) && list.length > 0 && new Set(list).size === list.length && list.every(n => from.includes(n))), others = s.names.filter(n => !liberosOf(s).includes(n));
  if (!sportOf(s).sets) return [...TURNS, ...TURN_WISHES].every(key => s[key] === undefined);
  return names(s.setters, others) && names(s.relieved, liberosOf(s).length ? others : []) && names(s.servedFor, s.relieved ?? []) && TURN_WISHES.every(key => s[key] === undefined || s[key] === true);
}
export function setAllSets({ allSets, ...s }, all) { return all ? { ...s, allSets: true } : s; }
export function setLiberos(s, now) {
  const court = s.court.map(n => (now.includes(n) ? null : n)), back = liberosOf(s).filter(n => !now.includes(n));
  return seated(withTurns({ ...withLiberos(s, now), court, bench: [...s.bench.filter(n => !now.includes(n)), ...back] }, {}));
}

// By lines, or by minutes as before.
export function setByLines({ units, ...s }, yes) { return yes ? { ...s, units: units ?? { count: null, share: false, own: [] } } : s; }
function areUnits(s) {
  const { units } = s, kind = sportOf(s).units;
  if (units === undefined) return kind !== 'always';
  const number = n => Number.isInteger(n) && n >= 1 && n <= 4;
  return !!kind && !!units && typeof units === 'object' && typeof units.share === 'boolean' && (units.count === null || (Array.isArray(units.count) && units.count.length === 2 && units.count.every(number)))
    && Array.isArray(units.own) && units.own.every(x => x && number(x.period) && Array.isArray(x.order) && x.order.every(n => s.names.includes(n)));
}

// Everybody on the court finds a place in the new formation: his position, or one
// in his line, or the nearest that is free. The goalkeeper stays. Where there is
// room for fewer, who is left goes to the bench; where there is room for more,
// the bench comes on.
function moveTo(s, next) {
  const was = spotsOf(s), spots = spotsOf(next), wasLine = linesOf(s), line = linesOf(next), court = spots.map(() => null);
  let left = s.court.map((name, from) => ({ name, from })).filter(x => x.name !== null);
  const rules = [(i, j) => was[i][0] === spots[j][0], (i, j) => wasLine[i] === line[j], (i, j) => j > 0 || !sportOf(next).keeper || !left.some(x => x.from !== i)];
  for (const fits of rules) {
    const pairs = left.flatMap(({ name, from }) => spots.flatMap((to, j) => (court[j] === null && fits(from, j) ? [{ name, j, far: Math.hypot(to[1] - was[from][1], to[2] - was[from][2]) }] : [])));
    for (const { name, j } of pairs.sort((a, b) => a.far - b.far)) if (court[j] === null && !court.includes(name)) court[j] = name;
    left = left.filter(x => !court.includes(x.name));
  }
  return seated({ ...next, court, bench: [...left.map(x => x.name), ...s.bench] });
}

export function setFormation(s, formation) { return formation === s.formation ? s : inBoth(s, x => moveTo(x, { ...x, formation })); }

export function setGame(s, game) {
  if (game === s.game) return s;
  return GAMES[game].sport === GAMES[s.game].sport ? inBoth(s, x => toGame(x, game)) : toGame(ownStart(oldStart(s)), game);
}
function toGame(s, game) {
  // A time in sets says nothing about one in minutes, nor when somebody comes.
  if (!!sportOf(s).sets !== !!sportOf({ game }).sets) s = { ...setAllSets(s, false), ...timeOf(s.game), notes: s.notes.filter(x => x.noDouble).map(x => ({ ...x, from: 0, to: null })) };
  if (!GAMES[game].libero) s = setLiberos(s, []);
  if (!sportOf({ game }).sets) s = withTurns(s, { setters: [], bySetter: false, rotations: false });
  const typed = isTyped(s);
  if (!SPORTS[GAMES[game].sport].front) { const { uncontested, ...rest } = withRoles(s, () => []); s = rest; }
  s = setByLines(s, SPORTS[GAMES[game].sport].units === 'always');
  const formation = Object.keys(GAMES[game].formations)[0], size = GAMES[game].formations[formation].length;
  const usual = timeOf(s.game), untouched = Object.keys(usual).every(k => usual[k] === s[k]);      // a time the coach has set stays
  const next = { ...s, ...(untouched ? timeOf(game) : {}), game, formation };
  if (SPORTS[GAMES[game].sport].front && (typed || !sportOf(s).front)) return asTyped(next);
  if (GAMES[game].sport === GAMES[s.game].sport) return moveTo(s, next);
  const everybody = typed ? s.names : [...s.court.filter(Boolean), ...s.bench];
  return seated({ ...next, court: Array.from({ length: size }, (_, i) => everybody[i] ?? null), bench: everybody.slice(size) });
}

// Without a time that divides well, the nearest smaller number of changes.
export function setTime(s, part) {
  if (sportOf(s).sets) { const next = { ...s, ...part }; return { ...next, periods: next.periods > 3 ? 5 : 3, minutes: 1, changes: next.changes ? 1 : 0 }; }
  const next = { ...s, ...part }, whole = (n, most) => Math.min(most, Math.max(1, Math.round(n) || 1));
  next.periods = whole(next.periods, MOST_PERIODS); next.minutes = whole(next.minutes, MOST_MINUTES);
  next.changes = possibleChanges(next.periods, next.minutes).filter(c => c <= next.changes).at(-1);
  return next;
}
// A goalkeeper, and a half-time to change at.
export const canChangeKeeper = s => sportOf(s).keeper && (s.units ? s.names.length > 1 : s.periods % 2 === 0);

// Two places change what they hold: { court: 3 } and { bench: 0 }. Then the line-up is the
// coach's own.
export function swap(s, a, b) {
  const next = { ...s, court: [...s.court], bench: [...s.bench] };
  const list = at => ('court' in at ? [next.court, at.court] : [next.bench, at.bench]), [la, i] = list(a), [lb, j] = list(b);
  [la[i], lb[j]] = [lb[j], la[i]];
  return madeOwn(s, next);
}

export const noteOf = (s, name) => s.notes.find(x => x.name === name) ?? { name, from: 0, to: null, noDouble: false };
export function setNote(s, name, part) {
  const note = { ...noteOf(s, name), ...part }, others = s.notes.filter(x => x.name !== name);
  return { ...s, notes: note.from || note.to !== null || note.noDouble ? [...others, note] : others };
}

// What comes back from the device: may be old, or not ours. What is new since
// then is added first.
export const complete = s => ({ second: null, notes: [], edits: [], remade: false, ...s });
export const asBefore = s => (sportOf(s).apart ? { ...s, before: true } : s);
function areStarts({ starts: x, court }, text) {
  const pairs = list => Array.isArray(list) && list.every(p => Array.isArray(p) && p.length === 2 && p.every(text)), names = list => Array.isArray(list) && list.every(text);
  if (!x || typeof x !== 'object' || !x.base || !Array.isArray(x.base.court) || !names(x.base.bench) || ![x.renamed, x.ok, x.no].every(pairs) || !names(x.quiet)) return false;
  const all = [...x.base.court.filter(n => n !== null), ...x.base.bench];
  return x.base.court.length === court.length && all.every(text) && new Set(all).size === all.length && [x.own, x.base.typed].every(y => y === undefined || y === true);
}
export function isState(s) {
  const text = x => typeof x === 'string';
  if (!s || !GAMES[s.game]?.formations[s.formation] || !text(s.text) || ![s.names, s.court, s.bench].every(Array.isArray)) return false;
  if (!isTime(s) || !areUnits(s) || typeof s.keeperChanges !== 'boolean') return false;
  const ours = n => n === null || s.names.includes(n), minute = m => Number.isInteger(m * 2) && m >= 0, blocks = s.periods * (s.changes + 1);
  if (!Array.isArray(s.notes) || !Array.isArray(s.edits) || typeof s.remade !== 'boolean' || !ours(s.second)) return false;
  if (!s.notes.every(x => x && s.names.includes(x.name) && minute(x.from) && (x.to === null || minute(x.to)) && typeof x.noDouble === 'boolean')) return false;
  if (!s.edits.every(x => x && Number.isInteger(x.block) && x.block > 0 && x.block < blocks && Array.isArray(x.court) && x.court.length === s.court.length && x.court.every(ours))) return false;
  if (!Array.isArray(liberosOf(s)) || liberosOf(s).length > 2 || (s.liberos !== undefined && (!GAMES[s.game].libero || !s.liberos.length)) || (s.allSets !== undefined && (!sportOf(s).sets || s.allSets !== true))) return false;
  if (!areTurns(s)) return false;
  if (s.before !== undefined && (s.before !== true || !sportOf(s).apart)) return false;
  // What the last matches say: quarters of a block, at most one block more or less.
  const owed = x => Array.isArray(x) && x.length === 2 && text(x[0]) && Number.isInteger(x[1] * 4) && x[1] !== 0 && Math.abs(x[1]) <= 1;
  if ((s.alone !== undefined && s.alone !== true) || (s.owed !== undefined && !(Array.isArray(s.owed) && s.owed.length > 0 && s.owed.every(owed) && new Set(s.owed.map(x => x[0])).size === s.owed.length))) return false;
  if (s.starts !== undefined && !areStarts(s, text)) return false;
  const some = (list, of) => list === undefined || (!!sportOf(s).front && Array.isArray(list) && list.length > 0 && new Set(list).size === list.length && list.every(n => of.includes(n)));
  if (!some(s.trained, s.names) || !some(s.onlyProp, trainedOf(s)) || !some(s.onlyHooker, trainedOf(s)) || s.onlyProp?.some(n => s.onlyHooker?.includes(n)) || (s.uncontested !== undefined && (!sportOf(s).front || s.uncontested !== true)) || refusal(s, s.court, s.bench)) return false;
  const placed = [...s.court.filter(n => n !== null), ...s.bench, ...liberosOf(s)];
  return s.court.length === spotsOf(s).length && placed.every(text) && [...placed].sort().join('\n') === [...s.names].sort().join('\n')
    && new Set(placed).size === placed.length && !(s.court.slice(frontOf(s)).includes(null) && s.bench.length);
}
