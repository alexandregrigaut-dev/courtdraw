import { useState } from 'react';
import type { Player } from '../engine/match';
import { getLive, startMatch } from '../db';
import { ROUNDS, roundLabel, useI18n } from '../i18n';
import { go } from '../router';

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function Setup() {
  const { t, lang } = useI18n();
  const [tournament, setTournament] = useState('');
  const [date, setDate] = useState(today);
  const [round, setRound] = useState('');
  const [p1, setP1] = useState(() => localStorage.getItem('lastP1') || t.defaultP1);
  const [p2, setP2] = useState<string>(t.defaultP2);
  const [server, setServer] = useState<Player | null>(null);
  const [busy, setBusy] = useState(false);

  const n1 = p1.trim() || t.defaultP1;
  const n2 = p2.trim() || t.defaultP2;

  const start = async () => {
    if (server === null || busy) return;
    if ((await getLive()) && !confirm(t.confirmReplace)) return;
    setBusy(true);
    localStorage.setItem('lastP1', n1);
    await startMatch({ tournament: tournament.trim(), date, round, p1: n1, p2: n2, firstServer: server });
    go('/live', true);
  };

  return (
    <main className="screen setup">
      <header className="topbar">
        <button className="btn btn-ghost" onClick={() => go('/')}>
          ← {t.back}
        </button>
        <h1 className="topbar-title">{t.setupTitle}</h1>
        <span className="topbar-spacer" />
      </header>

      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <label className="field">
          <span className="label">{t.tournament}</span>
          <input
            type="text"
            value={tournament}
            onChange={(e) => setTournament(e.target.value)}
            placeholder={t.tournamentPh}
            autoComplete="off"
            enterKeyHint="next"
          />
        </label>

        <div className="field-row">
          <label className="field">
            <span className="label">{t.date}</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span className="label">{t.round}</span>
            <select value={round} onChange={(e) => setRound(e.target.value)}>
              <option value="">{t.roundNone}</option>
              {ROUNDS.map((r) => (
                <option key={r} value={r}>
                  {roundLabel(lang, r)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="label">{t.player1}</span>
          <input
            type="text"
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            onFocus={(e) => e.target.select()}
            autoComplete="off"
            maxLength={40}
          />
        </label>
        <label className="field">
          <span className="label">{t.player2}</span>
          <input
            type="text"
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            onFocus={(e) => e.target.select()}
            autoComplete="off"
            maxLength={40}
          />
        </label>

        <fieldset className="field">
          <legend className="label">{t.whoServes}</legend>
          <div className="tiles">
            {([0, 1] as const).map((p) => (
              <button
                type="button"
                key={p}
                className={`tile${server === p ? ' on' : ''}`}
                aria-pressed={server === p}
                onClick={() => setServer(p)}
              >
                <span className="tile-ball" aria-hidden="true" />
                <span className="tile-name">{p === 0 ? n1 : n2}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="btn btn-primary btn-xl" disabled={server === null || busy}>
          {server === null ? t.pickServer : t.start}
        </button>
      </form>
    </main>
  );
}
