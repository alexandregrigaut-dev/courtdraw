import { describe, expect, it } from 'vitest';
import {
  type Action, type MatchState, type Player,
  applyAction, callLine, createMatch, isBreakPoint, pointLabels, replay, scoreLine,
  setsWon, tiebreakServer,
} from './match';
import { summarize, fmtFrac, fmtPct } from './stats';

const IN: Action = { t: 'serve', r: 'in' };
const OUT: Action = { t: 'serve', r: 'out' };
const ACE: Action = { t: 'serve', r: 'ace' };
const WORDS = { deuce: 'Deuce', all: 'all', ad: 'Ad' };
const NAMES: [string, string] = ['Anna', 'Bea'];

/** Records every action so tests can replay / undo. */
class Rec {
  log: Action[] = [];
  states: MatchState[];
  constructor(first: Player = 0) {
    this.states = [createMatch(first)];
  }
  get s() {
    return this.states[this.states.length - 1];
  }
  do(...as: Action[]) {
    for (const a of as) {
      this.log.push(a);
      this.states.push(applyAction(this.s, a));
    }
    return this;
  }
  undo(n = 1) {
    for (let i = 0; i < n; i++) {
      this.log.pop();
      this.states.pop();
    }
    return this;
  }
  /** point to p via a serve in + winner by p */
  point(p: Player, n = 1) {
    for (let i = 0; i < n; i++) this.do(IN, { t: 'rally', p, o: 'winner' });
    return this;
  }
  game(p: Player, n = 1) {
    for (let i = 0; i < n; i++) this.point(p, 4);
    return this;
  }
  /** Each player holds serve until 6–6. */
  toSixAll() {
    for (let i = 0; i < 12; i++) this.game(this.s.server);
    return this;
  }
  set(p: Player) {
    return this.game(p, 6);
  }
}

describe('points & games', () => {
  it('starts 0–0 with the chosen server on 1st serve', () => {
    const s = createMatch(1);
    expect(s.server).toBe(1);
    expect(s.phase).toBe('first');
    expect(pointLabels(s)).toEqual(['0', '0']);
    expect(callLine(s, NAMES, WORDS)).toBe('0–0');
  });

  it('calls the score server-first, with "all" for level scores', () => {
    const r = new Rec(0).point(0, 2).point(1);
    expect(callLine(r.s, NAMES, WORDS)).toBe('30–15');
    expect(pointLabels(r.s)).toEqual(['30', '15']);
    r.point(1);
    expect(callLine(r.s, NAMES, WORDS)).toBe('30–all');
    const r2 = new Rec(1).point(0);
    expect(callLine(r2.s, NAMES, WORDS)).toBe('0–15'); // server Bea has 0
    r2.point(1);
    expect(callLine(r2.s, NAMES, WORDS)).toBe('15–all');
  });

  it('handles deuce and advantage', () => {
    const r = new Rec(0).point(0, 3).point(1, 3);
    expect(callLine(r.s, NAMES, WORDS)).toBe('Deuce');
    expect(pointLabels(r.s)).toEqual(['40', '40']);
    r.point(1);
    expect(callLine(r.s, NAMES, WORDS)).toBe('Ad Bea');
    expect(pointLabels(r.s)).toEqual(['40', 'Ad']);
    r.point(0);
    expect(callLine(r.s, NAMES, WORDS)).toBe('Deuce');
    r.point(0);
    expect(callLine(r.s, NAMES, WORDS)).toBe('Ad Anna');
    expect(r.s.games).toEqual([0, 0]);
    r.point(0);
    expect(r.s.games).toEqual([1, 0]);
    expect(r.s.points).toEqual([0, 0]);
  });

  it('double fault gives the point to the receiver', () => {
    const r = new Rec(0).do(OUT);
    expect(r.s.phase).toBe('second');
    r.do(OUT);
    expect(r.s.points).toEqual([0, 1]);
    expect(r.s.phase).toBe('first');
    const st = r.s.stats[0];
    expect(st.doubleFaults).toBe(1);
    expect(st.firstFault).toBe(1);
    expect(st.secondIn).toBe(0);
    expect(r.s.stats[1].pointsWon).toBe(1);
  });

  it('ace on 1st and 2nd serve gives the point to the server', () => {
    const r = new Rec(0).do(ACE);
    expect(r.s.points).toEqual([1, 0]);
    expect(r.s.stats[0]).toMatchObject({ aces: 1, firstIn: 1, wonOn1st: 1 });
    r.do(OUT, ACE);
    expect(r.s.points).toEqual([2, 0]);
    expect(r.s.stats[0]).toMatchObject({ aces: 2, firstFault: 1, secondIn: 1, wonOn2nd: 1 });
  });

  it('rally outcomes credit the right player', () => {
    const r = new Rec(0);
    r.do(IN, { t: 'rally', p: 1, o: 'winner' });
    expect(r.s.points).toEqual([0, 1]);
    r.do(IN, { t: 'rally', p: 1, o: 'ue' });
    expect(r.s.points).toEqual([1, 1]);
    r.do(OUT, IN, { t: 'rally', p: 1, o: 'fe' });
    expect(r.s.points).toEqual([2, 1]);
    expect(r.s.stats[1]).toMatchObject({ winners: 1, ue: 1, fe: 1, pointsWon: 1 });
    expect(r.s.stats[0]).toMatchObject({ wonOn1st: 1, wonOn2nd: 1, pointsWon: 2 });
  });

  it('ignores actions that do not fit the phase', () => {
    const s = createMatch(0);
    expect(applyAction(s, { t: 'rally', p: 0, o: 'winner' })).toBe(s);
    expect(applyAction(s, { t: 'decider', k: 'super' })).toBe(s);
  });

  it('alternates the server every game', () => {
    const r = new Rec(1);
    const servers: Player[] = [];
    for (let i = 0; i < 5; i++) {
      servers.push(r.s.server);
      r.game(0);
    }
    expect(servers).toEqual([1, 0, 1, 0, 1]);
  });
});

describe('tiebreak', () => {
  it('rotates serve 1-2-2 and the first receiver serves the next game', () => {
    const r = new Rec(0).toSixAll();
    expect(r.s.games).toEqual([6, 6]);
    expect(r.s.mode).toBe('tiebreak');
    expect(r.s.tbFirst).toBe(0); // P0 served game 1, so game 13 too
    const servers: Player[] = [];
    // play to 6–6 in the tiebreak, alternating point winners
    for (let i = 0; i < 12; i++) {
      servers.push(r.s.server);
      r.point((i % 2) as Player);
    }
    expect(servers).toEqual([0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0]);
    expect(pointLabels(r.s)).toEqual(['6', '6']);
    expect(callLine(r.s, NAMES, WORDS)).toBe('6–6');
    r.point(1);
    expect(r.s.sets).toHaveLength(0); // 6–7 isn't enough: win by 2
    r.point(1);
    expect(r.s.sets).toEqual([{ games: [6, 7], tb: [6, 8] }]);
    expect(r.s.mode).toBe('regular');
    expect(r.s.server).toBe(1); // P1 received first in the tiebreak
    expect(r.s.games).toEqual([0, 0]);
  });

  it('tiebreakServer matches the rule', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => tiebreakServer(1, n))).toEqual([1, 0, 0, 1, 1, 0, 0]);
  });

  it('excludes tiebreak points from break points and service games, not from serve stats', () => {
    const r = new Rec(0).toSixAll();
    const before = structuredClone(r.s.stats);
    // receiver (P1) leads 3–0 then 4–0 in the tiebreak: not break points
    r.point(1, 4);
    expect(r.s.stats[0].bpFaced).toBe(before[0].bpFaced);
    expect(r.s.stats[1].bpFaced).toBe(before[1].bpFaced);
    r.point(1, 3);
    expect(r.s.sets).toHaveLength(1);
    expect(r.s.stats[0].serviceGames).toBe(6);
    expect(r.s.stats[1].serviceGames).toBe(6);
    const served0 = r.s.stats[0].firstIn - before[0].firstIn;
    const served1 = r.s.stats[1].firstIn - before[1].firstIn;
    expect(served0 + served1).toBe(7); // tiebreak points do count as serve points
  });
});

describe('sets, match end and the deciding set', () => {
  it('wins a set at 6–4 but not at 6–5', () => {
    const r = new Rec(0).game(0, 5).game(1, 5).game(0);
    expect(r.s.sets).toHaveLength(0);
    expect(r.s.games).toEqual([6, 5]);
    r.game(0);
    expect(r.s.sets).toEqual([{ games: [7, 5] }]);
    const r2 = new Rec(0).game(0, 4).game(1, 4).game(0, 2);
    expect(r2.s.sets).toEqual([{ games: [6, 4] }]);
  });

  it('ends 2–0 without ever offering the decider', () => {
    const r = new Rec(0).set(0);
    expect(r.s.phase).toBe('first');
    r.set(0);
    expect(r.states.some((s) => s.phase === 'decider')).toBe(false);
    expect(r.s.phase).toBe('over');
    expect(r.s.winner).toBe(0);
    expect(scoreLine(r.s)).toBe('6–0 6–0');
    expect(applyAction(r.s, IN)).toBe(r.s);
  });

  it('pauses for the decider choice at one set all', () => {
    const r = new Rec(0).set(0).set(1);
    expect(setsWon(r.s)).toEqual([1, 1]);
    expect(r.s.phase).toBe('decider');
    expect(applyAction(r.s, IN)).toBe(r.s);
  });

  it('plays a normal 3rd set with a tiebreak at 6–6', () => {
    const r = new Rec(0).set(0).set(1).do({ t: 'decider', k: 'set' });
    expect(r.s.mode).toBe('regular');
    expect(r.s.phase).toBe('first');
    r.toSixAll();
    expect(r.s.mode).toBe('tiebreak');
    r.point(0, 7);
    expect(r.s.phase).toBe('over');
    expect(r.s.winner).toBe(0);
    expect(scoreLine(r.s)).toBe('6–0 0–6 7–6');
  });

  it('super tiebreak: first to 10, win by 2, with tiebreak serve rotation', () => {
    const r = new Rec(0).set(0).set(1);
    // 12 games played, P0 served first → P0 due to serve game 13
    expect(r.s.server).toBe(0);
    r.do({ t: 'decider', k: 'super' });
    expect(r.s.mode).toBe('super');
    expect(r.s.tbFirst).toBe(0);
    const servers: Player[] = [];
    for (let i = 0; i < 18; i++) {
      servers.push(r.s.server);
      r.point((i % 2) as Player);
    }
    expect(servers.slice(0, 7)).toEqual([0, 1, 1, 0, 0, 1, 1]);
    expect(pointLabels(r.s)).toEqual(['9', '9']);
    r.point(1);
    expect(r.s.phase).not.toBe('over'); // 9–10
    r.point(0);
    r.point(0); // 11–10
    expect(r.s.phase).not.toBe('over');
    r.point(1).point(1).point(1); // 11–11, 11–12, 11–13
    expect(r.s.phase).toBe('over');
    expect(r.s.winner).toBe(1);
    expect(r.s.sets[2]).toEqual({ games: [11, 13], superTb: true });
    expect(scoreLine(r.s)).toBe('6–0 0–6 [11–13]');
  });

  it('super tiebreak won 11–9 and shown in brackets', () => {
    const r = new Rec(1).game(0, 4).game(1, 4).game(0, 2).set(1).do({ t: 'decider', k: 'super' });
    r.point(0, 9).point(1, 9);
    expect(r.s.phase).toBe('first');
    r.point(0);
    expect(r.s.phase).toBe('first'); // 10–9 is not enough
    r.point(0);
    expect(r.s.winner).toBe(0);
    expect(scoreLine(r.s)).toBe('6–4 0–6 [11–9]');
  });

  it('the player due to serve the next game serves first in the super tiebreak', () => {
    // set 2 decided in a tiebreak first served by P0 → P1 due to serve next
    const r = new Rec(0).set(0); // 6 games: P0 due again
    expect(r.s.server).toBe(0);
    r.toSixAll(); // tiebreak first server = P0 (12 games later)
    expect(r.s.tbFirst).toBe(0);
    r.point(1, 7);
    expect(r.s.phase).toBe('decider');
    expect(r.s.server).toBe(1);
    r.do({ t: 'decider', k: 'super' });
    expect(r.s.tbFirst).toBe(1);
    expect(r.s.server).toBe(1);
  });

  it('shows the in-progress set or super tiebreak when asked', () => {
    const r = new Rec(0).set(0).game(1, 2);
    expect(scoreLine(r.s, true)).toBe('6–0 0–2');
    r.game(1, 4).do({ t: 'decider', k: 'super' }).point(0, 3);
    expect(scoreLine(r.s, true)).toBe('6–0 0–6 [3–0]');
  });
});

describe('break points & service games', () => {
  it('counts break points faced/saved and service games held', () => {
    const r = new Rec(0);
    // P0 serves: 0–40 → three break points
    r.point(1, 3);
    expect(isBreakPoint(r.s)).toBe(true);
    r.point(0); // saved (15–40)
    r.point(0); // saved (30–40)
    r.point(0); // saved → deuce
    expect(isBreakPoint(r.s)).toBe(false);
    r.point(1); // Ad receiver → BP
    expect(isBreakPoint(r.s)).toBe(true);
    r.point(1); // converted
    const p0 = r.s.stats[0];
    expect(p0.bpFaced).toBe(4);
    expect(p0.bpSaved).toBe(3);
    expect(p0.serviceGames).toBe(1);
    expect(p0.serviceHeld).toBe(0);
    // P1 serves and holds
    r.game(1);
    expect(r.s.stats[1]).toMatchObject({ serviceGames: 1, serviceHeld: 1, bpFaced: 0 });
    const s0 = summarize(r.s, 0);
    expect(fmtFrac(s0.bpSaved)).toBe('3/4');
    expect(fmtFrac(s0.serviceGames)).toBe('0/1');
    expect(fmtFrac(s0.bpConverted)).toBe('–');
    expect(fmtFrac(s0.returnGamesWon)).toBe('0/1');
    const s1 = summarize(r.s, 1);
    expect(fmtFrac(s1.bpConverted)).toBe('1/4');
    expect(fmtFrac(s1.returnGamesWon)).toBe('1/1');
  });
});

describe('stats summary', () => {
  it('shows dashes before any data', () => {
    const s = summarize(createMatch(0), 0);
    expect(fmtPct(s.pointsWon)).toBe('–');
    expect(fmtPct(s.firstIn)).toBe('–');
    expect(fmtFrac(s.bpSaved)).toBe('–');
  });

  it('computes serve and return percentages', () => {
    const r = new Rec(0);
    r.do(ACE); // P0 1st in, won
    r.do(IN, { t: 'rally', p: 0, o: 'ue' }); // P0 1st in, lost
    r.do(OUT, IN, { t: 'rally', p: 1, o: 'fe' }); // 2nd in, won
    r.do(OUT, OUT); // DF
    const a = summarize(r.s, 0);
    expect(a.firstIn).toMatchObject({ num: 2, den: 4, pct: 50 });
    expect(a.firstWon).toMatchObject({ num: 1, den: 2, pct: 50 });
    expect(a.secondWon).toMatchObject({ num: 1, den: 2, pct: 50 });
    expect(a.pointsWon).toMatchObject({ num: 2, den: 4 });
    expect(a.aces).toBe(1);
    expect(a.doubleFaults).toBe(1);
    expect(a.ue).toBe(1);
    const b = summarize(r.s, 1);
    expect(b.firstReturnWon).toMatchObject({ num: 1, den: 2 });
    expect(b.secondReturnWon).toMatchObject({ num: 1, den: 2 });
    expect(b.returnPointsWon).toMatchObject({ num: 2, den: 4, pct: 50 });
    expect(b.fe).toBe(1);
  });
});

describe('undo', () => {
  const same = (a: MatchState, b: MatchState) => expect(a).toEqual(b);

  it('replaying the log reproduces every snapshot', () => {
    const r = new Rec(1).game(0, 3).point(1, 2).do(OUT);
    const states = replay(1, r.log);
    expect(states).toHaveLength(r.states.length);
    same(states[states.length - 1], r.s);
  });

  it('undoes across a game and a set boundary', () => {
    const r = new Rec(0).game(0, 5).point(0, 3);
    const before = r.s;
    r.point(0); // wins game & set
    expect(r.s.sets).toHaveLength(1);
    expect(r.s.server).toBe(0);
    r.undo(2); // undo winner + serve in
    same(r.s, before);
    same(replay(0, r.log)[r.log.length], before);
    expect(r.s.sets).toHaveLength(0);
    expect(r.s.games).toEqual([5, 0]);
    expect(r.s.server).toBe(1);
  });

  it('undoes across the decider choice and the last point of the match', () => {
    const r = new Rec(0).set(0).set(1);
    const atChoice = r.s;
    r.do({ t: 'decider', k: 'super' });
    r.undo();
    same(r.s, atChoice);
    expect(r.s.phase).toBe('decider');
    r.do({ t: 'decider', k: 'set' }).set(1);
    expect(r.s.phase).toBe('over');
    r.undo(); // undo the match-winning point's winner tap
    expect(r.s.phase).toBe('rally');
    expect(r.s.winner).toBe(null);
    r.undo(); // the serve in
    expect(r.s.phase).toBe('first');
    // undo all the way back past the choice
    r.undo(r.log.length - 0);
    same(r.s, createMatch(0));
  });
});
