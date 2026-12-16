import { type MatchState, totalPoints } from '../engine/match';
import { fmtFrac, fmtPct, summarize } from '../engine/stats';
import { useI18n } from '../i18n';

interface Props {
  state: MatchState;
  names: [string, string];
}

export function StatsPanel({ state, names }: Props) {
  const { t } = useI18n();

  if (totalPoints(state) === 0) {
    return (
      <section className="card stats stats-empty" aria-label={t.stats}>
        <p>{t.statsEmpty}</p>
      </section>
    );
  }

  const a = summarize(state, 0);
  const b = summarize(state, 1);

  const Row = ({ label, value }: { label: string; value: string }) => (
    <div className="st-row">
      <span className="st-label">{label}</span>
      <span className="st-val">{value}</span>
    </div>
  );

  return (
    <section className="stats" aria-label={t.stats}>
      <div className="card st-head">
        <div>
          <div className="label">{names[0]}</div>
          <div className="label dim">{t.pointsWon}</div>
        </div>
        <div className="st-big">{fmtPct(a.pointsWon)}</div>
      </div>

      <div className="card st-counts">
        {([
          [t.aces, a.aces], [t.df, a.doubleFaults], [t.w, a.winners], [t.ue, a.ue], [t.fe, a.fe],
        ] as const).map(([l, v]) => (
          <div key={l} className="st-count">
            <span className="st-count-v">{v}</span>
            <span className="label dim">{l}</span>
          </div>
        ))}
      </div>

      <div className="st-cols">
        <div className="card st-col">
          <h3 className="label">{t.serve}</h3>
          <Row label={t.firstInPct} value={fmtPct(a.firstIn)} />
          <Row label={t.firstWonPct} value={fmtPct(a.firstWon)} />
          <Row label={t.secondWonPct} value={fmtPct(a.secondWon)} />
          <Row label={t.bpSaved} value={fmtFrac(a.bpSaved)} />
          <Row label={t.serviceGames} value={fmtFrac(a.serviceGames)} />
        </div>
        <div className="card st-col">
          <h3 className="label">{t.return}</h3>
          <Row label={t.firstRetWon} value={fmtPct(a.firstReturnWon)} />
          <Row label={t.secondRetWon} value={fmtPct(a.secondReturnWon)} />
          <Row label={t.retPointsWon} value={fmtPct(a.returnPointsWon)} />
          <Row label={t.bpConverted} value={fmtFrac(a.bpConverted)} />
          <Row label={t.retGamesWon} value={fmtFrac(a.returnGamesWon)} />
        </div>
      </div>

      <div className="card st-table-wrap">
        <h3 className="label">{t.bothPlayers}</h3>
        <table className="st-table">
          <colgroup>
            <col style={{ width: '31%' }} />
          </colgroup>
          <thead>
            <tr>
              <th />
              <th>{t.firstIn}</th>
              <th>{t.aces}</th>
              <th>{t.df}</th>
              <th>{t.w}</th>
              <th>{t.ue}</th>
              <th>{t.fe}</th>
            </tr>
          </thead>
          <tbody>
            {[a, b].map((s, i) => (
              <tr key={i}>
                <th scope="row">{names[i]}</th>
                <td>{fmtPct(s.firstIn)}</td>
                <td>{s.aces}</td>
                <td>{s.doubleFaults}</td>
                <td>{s.winners}</td>
                <td>{s.ue}</td>
                <td>{s.fe}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
