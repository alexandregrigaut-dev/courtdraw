import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { formatDate, roundLabel, useI18n } from '../i18n';
import { go } from '../router';
import { LangToggle } from '../components/LangToggle';
import { Trophy } from '../components/Scoreboard';

export function Home() {
  const { t, lang } = useI18n();
  const matches = useLiveQuery(() => db.matches.orderBy('createdAt').reverse().toArray(), []);
  const live = matches?.find((m) => m.status === 'live');
  const done = matches?.filter((m) => m.status === 'done') ?? [];

  return (
    <main className="screen home">
      <header className="topbar">
        <h1 className="brand">
          <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width={28} height={28} />
          {t.appName}
        </h1>
        <LangToggle />
      </header>

      <button className="btn btn-primary btn-xl" onClick={() => go('/new')}>
        {t.newMatch}
      </button>

      {live && (
        <button className="card resume" onClick={() => go('/live')}>
          <span className="label accent">{t.inProgress}</span>
          <span className="resume-names">
            {live.meta.p1} {t.vs} {live.meta.p2}
          </span>
          <span className="resume-score">{live.score || '0–0'}</span>
          <span className="resume-cta">{t.resume} →</span>
        </button>
      )}

      <h2 className="section-title">{t.history}</h2>
      {matches && done.length === 0 && <p className="muted empty">{t.noMatches}</p>}
      <ul className="history">
        {done.map((m) => {
          const result = m.winner === null ? t.unfinished : m.winner === 0 ? t.won : t.lost;
          const cls = m.winner === null ? 'unf' : m.winner === 0 ? 'won' : 'lost';
          const sub = [m.meta.tournament, roundLabel(lang, m.meta.round), formatDate(lang, m.meta.date)]
            .filter(Boolean)
            .join(' · ');
          return (
            <li key={m.id}>
              <button className="card hist-row" onClick={() => go(`/match/${m.id}`)}>
                <span className={`badge ${cls}`}>
                  {m.winner === 0 && <Trophy size={14} />}
                  {result}
                </span>
                <span className="hist-score">{m.score || '–'}</span>
                <span className="hist-names">
                  {m.meta.p1} {t.vs} {m.meta.p2}
                </span>
                {sub && <span className="hist-sub">{sub}</span>}
              </button>
            </li>
          );
        })}
      </ul>

      <footer className="home-foot">
        <a className="link" href="#/help">{t.addToHome}</a>
        <p className="muted small">{t.privacyNote}</p>
      </footer>
    </main>
  );
}
