import { useDevTools } from '../devToolsContext';
import { EMPTY_STATS, formatAttempt, statusLabel, summarize, worst } from './latencyStats';

export function LatencyBadge() {
    const { latency } = useDevTools();
    const summary = worst(
        latency.players.map((p) => summarize(latency.stats[p.playerId] ?? EMPTY_STATS)),
    );
    if (!summary) {
        return (
            <span className="devtools-latency-badge devtools-latency-unknown">
                Latence —<span className="devtools-sr-only"> (pas encore de mesure)</span>
            </span>
        );
    }
    const label = statusLabel(summary.status);
    const value = formatAttempt(summary, summary.estimate);
    return (
        <span className={`devtools-latency-badge devtools-latency-${summary.status}`}>
            <span className="devtools-latency-dot" aria-hidden="true" />
            Latence {value} · {label}
            <span className="devtools-sr-only"> (joueur le plus lent)</span>
        </span>
    );
}
