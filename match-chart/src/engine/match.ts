/**
 * Tennis scoring engine — pure, framework-free, fully deterministic.
 *
 * A match is a log of actions. `applyAction(state, action)` returns a new
 * state and never mutates its input, so the UI keeps a stack of snapshots
 * (one per tap) and undo is a simple pop. On reload the stack is rebuilt by
 * replaying the stored action log through `replay`.
 *
 * Format: best of 3 sets, sets to 6 (win by 2), tiebreak to 7 at 6–6,
 * advantage scoring. The deciding set is chosen live at one set all:
 * a normal 3rd set, or a super tiebreak to 10 (win by 2).
 */

export type Player = 0 | 1;
export type ServeResult = 'in' | 'out' | 'ace';
export type RallyOutcome = 'winner' | 'ue' | 'fe';
export type DeciderKind = 'set' | 'super';

export type Action =
  | { t: 'serve'; r: ServeResult }
  | { t: 'rally'; p: Player; o: RallyOutcome }
  | { t: 'decider'; k: DeciderKind };

/** regular game, 7-point tiebreak, or 10-point super tiebreak */
export type GameMode = 'regular' | 'tiebreak' | 'super';
export type Phase = 'first' | 'second' | 'rally' | 'decider' | 'over';

export interface PlayerStats {
  // as server
  firstIn: number;
  firstFault: number;
  secondIn: number;
  doubleFaults: number;
  aces: number;
  wonOn1st: number;
  wonOn2nd: number;
  // shot outcomes
  winners: number;
  ue: number;
  fe: number;
  pointsWon: number;
  // regular games only (tiebreaks excluded, as on the tours)
  bpFaced: number;
  bpSaved: number;
  serviceGames: number;
  serviceHeld: number;
}

export interface SetResult {
  /** games, or points for a super tiebreak */
  games: [number, number];
  /** tiebreak points when the set went 7–6 */
  tb?: [number, number];
  /** true when this "set" is the deciding super tiebreak */
  superTb?: boolean;
}

export interface MatchState {
  firstServer: Player;
  sets: SetResult[];
  games: [number, number];
  /** raw points in the current game / tiebreak (advantage: counts keep growing) */
  points: [number, number];
  mode: GameMode;
  server: Player;
  /** who served first in the current (super) tiebreak */
  tbFirst: Player | null;
  phase: Phase;
  decider: DeciderKind | null;
  winner: Player | null;
  /** the serve that started the current rally was a 2nd serve */
  onSecond: boolean;
  stats: [PlayerStats, PlayerStats];
}

export const other = (p: Player): Player => (p === 0 ? 1 : 0);

export function emptyStats(): PlayerStats {
  return {
    firstIn: 0, firstFault: 0, secondIn: 0, doubleFaults: 0, aces: 0,
    wonOn1st: 0, wonOn2nd: 0, winners: 0, ue: 0, fe: 0, pointsWon: 0,
    bpFaced: 0, bpSaved: 0, serviceGames: 0, serviceHeld: 0,
  };
}

export function createMatch(firstServer: Player): MatchState {
  return {
    firstServer,
    sets: [],
    games: [0, 0],
    points: [0, 0],
    mode: 'regular',
    server: firstServer,
    tbFirst: null,
    phase: 'first',
    decider: null,
    winner: null,
    onSecond: false,
    stats: [emptyStats(), emptyStats()],
  };
}

function clone(s: MatchState): MatchState {
  return {
    ...s,
    sets: s.sets.map((x) => ({
      games: [x.games[0], x.games[1]],
      ...(x.tb ? { tb: [x.tb[0], x.tb[1]] as [number, number] } : {}),
      ...(x.superTb ? { superTb: true } : {}),
    })),
    games: [s.games[0], s.games[1]],
    points: [s.points[0], s.points[1]],
    stats: [{ ...s.stats[0] }, { ...s.stats[1] }],
  };
}

/**
 * Server for point number `n` (0-based) of a tiebreak whose first server is
 * `first`: first serves 1 point, then each player serves 2 in turn.
 */
export function tiebreakServer(first: Player, n: number): Player {
  if (n === 0) return first;
  return Math.floor((n - 1) / 2) % 2 === 0 ? other(first) : first;
}

export function setsWon(s: MatchState): [number, number] {
  const w: [number, number] = [0, 0];
  for (const set of s.sets) w[set.games[0] > set.games[1] ? 0 : 1]++;
  return w;
}

/** Is the coming point a break point? (regular games only) */
export function isBreakPoint(s: MatchState): boolean {
  if (s.mode !== 'regular' || s.phase === 'over' || s.phase === 'decider') return false;
  const r = other(s.server);
  return s.points[r] >= 3 && s.points[r] > s.points[s.server];
}

/** Which actions are legal right now. */
export function canApply(s: MatchState, a: Action): boolean {
  switch (a.t) {
    case 'serve':
      return s.phase === 'first' || s.phase === 'second';
    case 'rally':
      return s.phase === 'rally';
    case 'decider':
      return s.phase === 'decider';
  }
}

/** Apply one action. Illegal actions return the input state unchanged. */
export function applyAction(prev: MatchState, a: Action): MatchState {
  if (!canApply(prev, a)) return prev;
  const s = clone(prev);
  const srv = s.server;
  const st = s.stats[srv];

  if (a.t === 'serve') {
    if (s.phase === 'first') {
      if (a.r === 'in') { st.firstIn++; s.phase = 'rally'; s.onSecond = false; }
      else if (a.r === 'out') { st.firstFault++; s.phase = 'second'; }
      else { st.firstIn++; st.aces++; finishPoint(s, srv, false); }
    } else {
      if (a.r === 'in') { st.secondIn++; s.phase = 'rally'; s.onSecond = true; }
      else if (a.r === 'out') { st.doubleFaults++; finishPoint(s, other(srv), true); }
      else { st.secondIn++; st.aces++; finishPoint(s, srv, true); }
    }
    return s;
  }

  if (a.t === 'rally') {
    const ps = s.stats[a.p];
    let w: Player;
    if (a.o === 'winner') { ps.winners++; w = a.p; }
    else if (a.o === 'ue') { ps.ue++; w = other(a.p); }
    else { ps.fe++; w = other(a.p); }
    finishPoint(s, w, s.onSecond);
    return s;
  }

  // decider choice at one set all
  s.decider = a.k;
  s.phase = 'first';
  if (a.k === 'super') {
    s.mode = 'super';
    s.tbFirst = s.server; // the player due to serve the next game serves first
  } else {
    s.mode = 'regular';
  }
  return s;
}

function finishPoint(s: MatchState, w: Player, onSecond: boolean): void {
  const srv = s.server;
  const rcv = other(srv);
  if (w === srv) {
    if (onSecond) s.stats[srv].wonOn2nd++;
    else s.stats[srv].wonOn1st++;
  }
  s.stats[w].pointsWon++;

  if (s.mode === 'regular') {
    if (s.points[rcv] >= 3 && s.points[rcv] > s.points[srv]) {
      s.stats[srv].bpFaced++;
      if (w === srv) s.stats[srv].bpSaved++;
    }
  }

  s.points[w]++;
  const l = other(w);
  s.phase = 'first';
  s.onSecond = false;

  if (s.mode === 'regular') {
    if (s.points[w] >= 4 && s.points[w] - s.points[l] >= 2) winGame(s, w);
    return;
  }

  const target = s.mode === 'tiebreak' ? 7 : 10;
  if (s.points[w] >= target && s.points[w] - s.points[l] >= 2) {
    if (s.mode === 'tiebreak') {
      s.games[w]++;
      const tb: [number, number] = [s.points[0], s.points[1]];
      const games: [number, number] = [s.games[0], s.games[1]];
      s.server = other(s.tbFirst as Player); // receiver of the tiebreak's first point serves next
      resetGame(s);
      winSet(s, w, { games, tb });
    } else {
      const games: [number, number] = [s.points[0], s.points[1]];
      resetGame(s);
      winSet(s, w, { games, superTb: true });
    }
    return;
  }
  s.server = tiebreakServer(s.tbFirst as Player, s.points[0] + s.points[1]);
}

function resetGame(s: MatchState): void {
  s.points = [0, 0];
  s.mode = 'regular';
  s.tbFirst = null;
}

function winGame(s: MatchState, w: Player): void {
  const srv = s.server;
  s.stats[srv].serviceGames++;
  if (w === srv) s.stats[srv].serviceHeld++;
  s.games[w]++;
  s.points = [0, 0];
  s.server = other(srv);
  const l = other(w);
  if (s.games[w] >= 6 && s.games[w] - s.games[l] >= 2) {
    const games: [number, number] = [s.games[0], s.games[1]];
    winSet(s, w, { games });
  } else if (s.games[0] === 6 && s.games[1] === 6) {
    s.mode = 'tiebreak';
    s.tbFirst = s.server;
  }
}

function winSet(s: MatchState, w: Player, result: SetResult): void {
  s.sets.push(result);
  s.games = [0, 0];
  const won = setsWon(s);
  if (won[w] === 2) {
    s.phase = 'over';
    s.winner = w;
  } else if (won[0] === 1 && won[1] === 1) {
    s.phase = 'decider';
  } else {
    s.phase = 'first';
  }
}

/** Rebuild every snapshot from an action log: states[0] is the start. */
export function replay(firstServer: Player, actions: Action[]): MatchState[] {
  const states = [createMatch(firstServer)];
  for (const a of actions) states.push(applyAction(states[states.length - 1], a));
  return states;
}

/* ------------------------------------------------------------------ */
/* Display helpers                                                     */
/* ------------------------------------------------------------------ */

const REG = ['0', '15', '30', '40'];

/** Chip labels for both players: 0/15/30/40/Ad, or plain points in tiebreaks. */
export function pointLabels(s: MatchState): [string, string] {
  const [a, b] = s.points;
  if (s.mode !== 'regular') return [String(a), String(b)];
  if (a >= 3 && b >= 3) {
    if (a === b) return ['40', '40'];
    return a > b ? ['Ad', '40'] : ['40', 'Ad'];
  }
  return [REG[a], REG[b]];
}

export interface CallWords {
  deuce: string;
  all: string; // e.g. "all" → "15–all"
  ad: string; // e.g. "Ad" → "Ad Anna"
}

/** Spoken call, server's score first: "30–15", "15–all", "Deuce", "Ad Anna", "4–3". */
export function callLine(s: MatchState, names: [string, string], w: CallWords): string {
  const a = s.points[s.server];
  const b = s.points[other(s.server)];
  if (s.mode !== 'regular') return `${a}–${b}`;
  if (a >= 3 && b >= 3) {
    if (a === b) return w.deuce;
    const leader = s.points[0] > s.points[1] ? 0 : 1;
    return `${w.ad} ${names[leader]}`;
  }
  if (a === b) return a === 0 ? '0–0' : `${REG[a]}–${w.all}`;
  return `${REG[a]}–${REG[b]}`;
}

export function formatSet(x: SetResult, sep = '–'): string {
  return x.superTb ? `[${x.games[0]}${sep}${x.games[1]}]` : `${x.games[0]}${sep}${x.games[1]}`;
}

/**
 * Score line from player 1's perspective, e.g. "6–4 3–6 [10–7]".
 * With `includeCurrent`, an unfinished set/super tiebreak in progress is appended.
 */
export function scoreLine(s: MatchState, includeCurrent = false): string {
  const parts = s.sets.map((x) => formatSet(x));
  if (includeCurrent && s.phase !== 'over') {
    if (s.mode === 'super') {
      if (s.points[0] + s.points[1] > 0) parts.push(`[${s.points[0]}–${s.points[1]}]`);
    } else if (s.games[0] + s.games[1] > 0) {
      parts.push(`${s.games[0]}–${s.games[1]}`);
    }
  }
  return parts.join(' ');
}

export function totalPoints(s: MatchState): number {
  return s.stats[0].pointsWon + s.stats[1].pointsWon;
}

/** Current set number, 1-based. */
export function currentSetNumber(s: MatchState): number {
  return Math.min(s.sets.length + 1, 3);
}
