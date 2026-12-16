import { type MatchState, type Player, pointLabels } from '../engine/match';

interface Props {
  state: MatchState;
  names: [string, string];
}

export function Trophy({ size = 18 }: { size?: number }) {
  return (
    <svg className="trophy" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v3H8v-3h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3V3Zm0 4H6v1a2 2 0 0 0 1 1.7V7Zm10 0v2.7A2 2 0 0 0 18 8V7h-1Z"
      />
    </svg>
  );
}

export function Scoreboard({ state, names }: Props) {
  const over = state.phase === 'over';
  const showChip = !over && state.phase !== 'decider';
  const showGames = !over && state.phase !== 'decider' && state.mode !== 'super';
  const chips = pointLabels(state);

  const row = (p: Player) => {
    const serving = !over && state.phase !== 'decider' && state.server === p;
    return (
      <div className={`sb-row${over && state.winner === p ? ' sb-winner' : ''}`} key={p}>
        <span className={`sb-dot${serving ? ' on' : ''}`} aria-label={serving ? 'serving' : undefined} />
        <span className="sb-name">{names[p]}</span>
        {over && state.winner === p && <Trophy />}
        <span className="sb-sets">
          {state.sets.map((x, i) => {
            const won = x.games[p] > x.games[p === 0 ? 1 : 0];
            const label = x.superTb ? `[${x.games[p]}]` : String(x.games[p]);
            return (
              <span key={i} className={`sb-set${over && won ? ' won' : ''}`}>
                {label}
                {x.tb && !won && <sup>{x.tb[p]}</sup>}
              </span>
            );
          })}
        </span>
        {showGames && <span className="sb-games">{state.games[p]}</span>}
        {showChip && <span className="sb-chip">{chips[p]}</span>}
      </div>
    );
  };

  return (
    <div className="card scoreboard" role="table" aria-label="Score">
      {row(0)}
      {row(1)}
    </div>
  );
}
