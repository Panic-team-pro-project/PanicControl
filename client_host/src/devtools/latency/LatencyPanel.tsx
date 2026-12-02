import { useDevTools } from '../devToolsContext';
import {
    EMPTY_STATS,
    SERVER_KEY,
    formatAttempt,
    formatMs,
    statusLabel,
    summarize,
} from './latencyStats';
import type { LatencyStatus } from './latencyStats';

function Status({ status }: { status: LatencyStatus }) {
    return (
        <span className={`devtools-latency-status devtools-latency-${status}`}>
            <span className="devtools-latency-dot" aria-hidden="true" />
            {statusLabel(status)}
        </span>
    );
}

export default function LatencyPanel() {
    const { latency } = useDevTools();
    const server = summarize(latency.stats[SERVER_KEY] ?? EMPTY_STATS);

    return (
        <div className="devtools-latency">
            <div className="devtools-latency-scroll">
                <table className="devtools-latency-table">
                    <caption>
                        Latence mesurée (objectif : moins de 100 ms entre l'appui et l'zécran)
                    </caption>
                    <thead>
                        <tr>
                            <th scope="col">Joueur</th>
                            <th scope="col">Aller-retour</th>
                            <th scope="col">Appui → écran (estimé)</th>
                            <th scope="col">Moyenne</th>
                            <th scope="col">Max</th>
                            <th scope="col">Pertes (10 dernières)</th>
                            <th scope="col">Statut</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <th scope="row">Serveur</th>
                            <td>{formatAttempt(server, server.last)}</td>
                            <td>—</td>
                            <td>{formatMs(server.average)}</td>
                            <td>{formatMs(server.max)}</td>
                            <td>{server.losses}</td>
                            <td>—</td>
                        </tr>
                        {latency.players.map((player) => {
                            const summary = summarize(
                                latency.stats[player.playerId] ?? EMPTY_STATS,
                            );
                            return (
                                <tr key={player.playerId}>
                                    <th scope="row">{player.name}</th>
                                    <td>{formatAttempt(summary, summary.last)}</td>
                                    <td>{formatAttempt(summary, summary.estimate)}</td>
                                    <td>{formatMs(summary.average)}</td>
                                    <td>{formatMs(summary.max)}</td>
                                    <td>{summary.losses}</td>
                                    <td>
                                        <Status status={summary.status} />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {latency.players.length === 0 && (
                <p className="devtools-empty">Aucun joueur connecté à mesurer.</p>
            )}
            <p className="devtools-note">
                L'appui → écran est estimé à la moitié de l'aller-retour. Les valeurs sont mesurées
                sur les 10 dernières mesures et se rafraîchissent chaque seconde tant que le mode
                développeur est ouvert.
            </p>
        </div>
    );
}
