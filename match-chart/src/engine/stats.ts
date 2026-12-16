import type { MatchState, Player, PlayerStats } from './match';
import { other } from './match';

/** A ratio with its parts; `pct` is null when there is no data yet. */
export interface Ratio {
  num: number;
  den: number;
  pct: number | null;
}

export const ratio = (num: number, den: number): Ratio => ({
  num,
  den,
  pct: den > 0 ? Math.round((num / den) * 100) : null,
});

export interface PlayerSummary {
  pointsWon: Ratio;
  aces: number;
  doubleFaults: number;
  winners: number;
  ue: number;
  fe: number;
  // serve
  firstIn: Ratio;
  firstWon: Ratio;
  secondWon: Ratio;
  bpSaved: Ratio;
  serviceGames: Ratio;
  // return (from the opponent's serve)
  firstReturnWon: Ratio;
  secondReturnWon: Ratio;
  returnPointsWon: Ratio;
  bpConverted: Ratio;
  returnGamesWon: Ratio;
}

const servePoints2nd = (s: PlayerStats) => s.secondIn + s.doubleFaults;

export function summarize(state: MatchState, p: Player): PlayerSummary {
  const me = state.stats[p];
  const op = state.stats[other(p)];
  const total = me.pointsWon + op.pointsWon;
  const opServeTotal = op.firstIn + servePoints2nd(op);
  const opServeWon = op.wonOn1st + op.wonOn2nd;
  return {
    pointsWon: ratio(me.pointsWon, total),
    aces: me.aces,
    doubleFaults: me.doubleFaults,
    winners: me.winners,
    ue: me.ue,
    fe: me.fe,
    firstIn: ratio(me.firstIn, me.firstIn + me.firstFault),
    firstWon: ratio(me.wonOn1st, me.firstIn),
    secondWon: ratio(me.wonOn2nd, servePoints2nd(me)),
    bpSaved: ratio(me.bpSaved, me.bpFaced),
    serviceGames: ratio(me.serviceHeld, me.serviceGames),
    firstReturnWon: ratio(op.firstIn - op.wonOn1st, op.firstIn),
    secondReturnWon: ratio(servePoints2nd(op) - op.wonOn2nd, servePoints2nd(op)),
    returnPointsWon: ratio(opServeTotal - opServeWon, opServeTotal),
    bpConverted: ratio(op.bpFaced - op.bpSaved, op.bpFaced),
    returnGamesWon: ratio(op.serviceGames - op.serviceHeld, op.serviceGames),
  };
}

export const fmtPct = (r: Ratio): string => (r.pct === null ? '–' : `${r.pct}%`);
export const fmtFrac = (r: Ratio): string => (r.den === 0 ? '–' : `${r.num}/${r.den}`);
