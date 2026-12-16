import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type Action, type MatchState, type Player,
  applyAction, callLine, currentSetNumber, replay, scoreLine, setsWon,
} from '../engine/match';
import { type MatchRecord, deleteMatch, finishMatch, getLive, saveProgress } from '../db';
import { useI18n } from '../i18n';
import { go } from '../router';
import { useWakeLock } from '../useWakeLock';
import { Scoreboard, Trophy } from '../components/Scoreboard';
import { StatsPanel } from '../components/StatsPanel';

const buzz = () => navigator.vibrate?.(8);

export function Live() {
  const { t } = useI18n();
  const [rec, setRec] = useState<MatchRecord | null>(null);
  const [states, setStates] = useState<MatchState[]>([]);
  const [menu, setMenu] = useState(false);
  const actions = useRef<Action[]>([]);

  useEffect(() => {
    getLive().then((m) => {
      if (!m) return go('/', true);
      actions.current = m.actions;
      setStates(replay(m.meta.firstServer, m.actions));
      setRec(m);
    });
  }, []);

  useWakeLock(rec !== null);

  const state = states[states.length - 1];

  const persist = useCallback(
    (next: MatchState[]) => {
      if (rec) saveProgress(rec.id, actions.current, next[next.length - 1]);
    },
    [rec],
  );

  const act = (a: Action) => {
    const next = applyAction(state, a);
    if (next === state) return;
    buzz();
    actions.current = [...actions.current, a];
    const ns = [...states, next];
    setStates(ns);
    persist(ns);
  };

  const undo = () => {
    if (states.length <= 1) return;
    buzz();
    actions.current = actions.current.slice(0, -1);
    const ns = states.slice(0, -1);
    setStates(ns);
    persist(ns);
  };

  if (!rec || !state) return <main className="screen" />;

  const names: [string, string] = [rec.meta.p1, rec.meta.p2];
  const sw = setsWon(state);
  const call = callLine(state, names, { deuce: t.deuce, all: t.all, ad: t.ad });

  let title: string;
  if (state.phase === 'over') title = t.matchOver;
  else if (state.mode === 'super') title = t.superTiebreak;
  else if (state.mode === 'tiebreak') title = t.tiebreak;
  else if (state.phase === 'decider') title = t.setsAll;
  else {
    title = `${t.set} ${currentSetNumber(state)}`;
    if (sw[0] + sw[1] > 0) title += ` · ${t.sets} ${sw[0]}–${sw[1]}`;
  }

  const save = async () => {
    await finishMatch(rec.id);
    go(`/match/${rec.id}`, true);
  };
  const endSave = async () => {
    await saveProgress(rec.id, actions.current, state);
    await finishMatch(rec.id);
    go('/', true);
  };
  const abandon = async () => {
    if (!confirm(t.confirmAbandon)) return;
    await deleteMatch(rec.id);
    go('/', true);
  };

  const srvName = names[state.server];

  return (
    <main className="screen live">
      <header className="topbar">
        <h1 className="topbar-title left">{title}</h1>
        <button className="btn btn-ghost" onClick={undo} disabled={states.length <= 1} aria-label={t.undo}>
          <UndoIcon /> {t.undo}
        </button>
        <button className="btn btn-ghost icon" onClick={() => setMenu(true)} aria-label={t.menu}>
          <MenuIcon />
        </button>
      </header>

      <Scoreboard state={state} names={names} />

      <section className="phase" aria-live="polite">
        {(state.phase === 'first' || state.phase === 'second') && (
          <>
            <p className="phase-line">
              <span>
                {state.phase === 'first' ? t.firstServe : t.secondServe} · <b>{srvName}</b>
              </span>
              <span className="call">{call}</span>
            </p>
            <div className="serve-grid">
              <button className="btn btn-primary btn-in" onClick={() => act({ t: 'serve', r: 'in' })}>
                {t.in}
              </button>
              <button className="btn btn-xl" onClick={() => act({ t: 'serve', r: 'out' })}>
                {state.phase === 'second' ? t.outDf : t.out}
              </button>
              <button className="btn btn-xl" onClick={() => act({ t: 'serve', r: 'ace' })}>
                {t.ace}
              </button>
            </div>
          </>
        )}

        {state.phase === 'rally' && (
          <>
            <p className="phase-line">
              <span>
                {t.pointInPlay} · <b>{call}</b>
              </span>
            </p>
            <div className="rally-grid">
              {([0, 1] as Player[]).map((p) => (
                <div className="rally-col" key={p}>
                  <div className="rally-name">{names[p]}</div>
                  <button className="btn btn-win" onClick={() => act({ t: 'rally', p, o: 'winner' })}>
                    {t.winner}
                  </button>
                  <button className="btn" onClick={() => act({ t: 'rally', p, o: 'ue' })}>
                    {t.unforced}
                  </button>
                  <button className="btn" onClick={() => act({ t: 'rally', p, o: 'fe' })}>
                    {t.forced}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {state.phase === 'decider' && (
          <>
            <p className="phase-line">
              <span>{t.oneSetAll}</span>
            </p>
            <div className="decider-grid">
              <button className="btn btn-decider" onClick={() => act({ t: 'decider', k: 'set' })}>
                <span>{t.thirdSet}</span>
                <small>{t.thirdSetSub}</small>
              </button>
              <button className="btn btn-decider" onClick={() => act({ t: 'decider', k: 'super' })}>
                <span>{t.superTb}</span>
                <small>{t.superTbSub}</small>
              </button>
            </div>
          </>
        )}

        {state.phase === 'over' && state.winner !== null && (
          <div className="over">
            <Trophy size={36} />
            <p className="over-name">
              {names[state.winner]} {t.wins}
            </p>
            <p className="over-score">{scoreLine(state)}</p>
            <button className="btn btn-primary btn-xl" onClick={save}>
              {t.saveMatch}
            </button>
          </div>
        )}
      </section>

      <StatsPanel state={state} names={names} />

      {menu && (
        <div className="sheet-backdrop" onClick={() => setMenu(false)}>
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button className="btn sheet-btn" onClick={endSave}>
              <span>{t.endSave}</span>
              <small>{t.endSaveSub}</small>
            </button>
            <button className="btn sheet-btn danger" onClick={abandon}>
              <span>{t.abandon}</span>
              <small>{t.abandonSub}</small>
            </button>
            <button className="btn btn-ghost sheet-btn" onClick={() => setMenu(false)}>
              {t.cancel}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

const UndoIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"
    />
  </svg>
);

const MenuIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="5" cy="12" r="2" fill="currentColor" />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
    <circle cx="19" cy="12" r="2" fill="currentColor" />
  </svg>
);
