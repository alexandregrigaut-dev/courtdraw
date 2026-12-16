import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { MatchState } from '../engine/match';
import { fmtFrac, fmtPct, summarize } from '../engine/stats';
import { type MatchRecord, db, deleteMatch, finalState } from '../db';
import { type Lang, type Strings, formatDate, roundLabel, useI18n } from '../i18n';
import { go } from '../router';
import { Scoreboard } from '../components/Scoreboard';
import { StatsPanel } from '../components/StatsPanel';

export function shareText(rec: MatchRecord, s: MatchState, t: Strings, lang: Lang): string {
  const { p1, p2 } = rec.meta;
  const result = s.winner === null ? t.unfinished : s.winner === 0 ? t.won : t.lost;
  const head = [rec.meta.tournament, roundLabel(lang, rec.meta.round), formatDate(lang, rec.meta.date)]
    .filter(Boolean)
    .join(' · ');
  const a = summarize(s, 0);
  const lines = [
    head,
    `${p1} ${t.vs} ${p2}`,
    `${rec.score || '–'} · ${result}`,
    '',
    `${p1}`,
    `${t.pointsWon}: ${fmtPct(a.pointsWon)}`,
    `${t.aces} ${a.aces} · ${t.df} ${a.doubleFaults} · ${t.w} ${a.winners} · ${t.ue} ${a.ue} · ${t.fe} ${a.fe}`,
    `${t.firstInPct}: ${fmtPct(a.firstIn)}`,
    `${t.firstWonPct}: ${fmtPct(a.firstWon)}`,
    `${t.secondWonPct}: ${fmtPct(a.secondWon)}`,
    `${t.bpSaved}: ${fmtFrac(a.bpSaved)}`,
    `${t.serviceGames}: ${fmtFrac(a.serviceGames)}`,
    `${t.retPointsWon}: ${fmtPct(a.returnPointsWon)}`,
    `${t.bpConverted}: ${fmtFrac(a.bpConverted)}`,
    `${t.retGamesWon}: ${fmtFrac(a.returnGamesWon)}`,
  ];
  return lines.filter((l, i) => !(i === 0 && !l)).join('\n');
}

export function Detail({ id }: { id: string }) {
  const { t, lang } = useI18n();
  const rec = useLiveQuery(() => db.matches.get(id), [id], null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(''), 2000);
    return () => clearTimeout(h);
  }, [toast]);

  if (rec === null) return <main className="screen" />;
  if (!rec) {
    return (
      <main className="screen">
        <header className="topbar">
          <button className="btn btn-ghost" onClick={() => go('/')}>← {t.back}</button>
        </header>
        <p className="muted">{t.notFound}</p>
      </main>
    );
  }

  const s = finalState(rec);
  const names: [string, string] = [rec.meta.p1, rec.meta.p2];
  const sub = [rec.meta.tournament, roundLabel(lang, rec.meta.round), formatDate(lang, rec.meta.date)]
    .filter(Boolean)
    .join(' · ');
  const result = s.winner === null ? t.unfinished : s.winner === 0 ? t.won : t.lost;
  const cls = s.winner === null ? 'unf' : s.winner === 0 ? 'won' : 'lost';

  const share = async () => {
    const text = shareText(rec, s, t, lang);
    if (navigator.share) {
      try {
        await navigator.share({ title: `${names[0]} ${t.vs} ${names[1]}`, text });
        return;
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setToast(t.copied);
    } catch {
      prompt('', text);
    }
  };

  const del = async () => {
    if (!confirm(t.confirmDelete)) return;
    await deleteMatch(rec.id);
    go('/', true);
  };

  return (
    <main className="screen detail">
      <header className="topbar">
        <button className="btn btn-ghost" onClick={() => go('/')}>← {t.back}</button>
      </header>

      <div className="detail-head">
        {sub && <p className="label dim">{sub}</p>}
        <h1 className="detail-names">
          {names[0]} <span className="dim">{t.vs}</span> {names[1]}
        </h1>
        <p className="detail-score">
          <span className={`badge ${cls}`}>{result}</span> {rec.score || '–'}
        </p>
      </div>

      <Scoreboard state={s} names={names} />
      <StatsPanel state={s} names={names} />

      <div className="detail-actions">
        <button className="btn btn-primary btn-xl" onClick={share}>{t.share}</button>
        <button className="btn danger" onClick={del}>{t.delete}</button>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
