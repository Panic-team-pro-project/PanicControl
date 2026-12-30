import type { JSX } from 'react';
import type { GameStats } from 'common/accounts';
import type { GameSummary } from 'common/gameManifest';
import { formatDate, formatWinRate, gameName, summarizeStats } from '../logic/profileStats';

interface PlayerStatsProps {
    stats: GameStats[];
    games: GameSummary[] | null;
}

export default function PlayerStats({ stats, games }: PlayerStatsProps): JSX.Element {
    if (stats.length === 0) {
        return <p>No matches played yet.</p>;
    }

    const summary = summarizeStats(stats);

    return (
        <>
            <dl className="stats-summary">
                <div>
                    <dt>Games played</dt>
                    <dd>{summary.played}</dd>
                </div>
                <div>
                    <dt>Wins</dt>
                    <dd>{summary.wins}</dd>
                </div>
                <div>
                    <dt>Win rate</dt>
                    <dd>{formatWinRate(summary.winRate)}</dd>
                </div>
                <div>
                    <dt>Most played game</dt>
                    <dd>
                        {summary.mostPlayedGameId === null
                            ? '—'
                            : gameName(games, summary.mostPlayedGameId)}
                    </dd>
                </div>
            </dl>
            <div className="account-table-scroll">
                <table className="account-table">
                    <caption>Statistics per game</caption>
                    <thead>
                        <tr>
                            <th scope="col">Game</th>
                            <th scope="col" className="account-num">
                                Played
                            </th>
                            <th scope="col" className="account-num">
                                Wins
                            </th>
                            <th scope="col" className="account-num">
                                Best score
                            </th>
                            <th scope="col">Last played</th>
                        </tr>
                    </thead>
                    <tbody>
                        {stats.map((entry) => (
                            <tr key={entry.gameId}>
                                <th scope="row">{gameName(games, entry.gameId)}</th>
                                <td className="account-num">{entry.played}</td>
                                <td className="account-num">{entry.wins}</td>
                                <td className="account-num">{entry.bestScore ?? '—'}</td>
                                <td>
                                    <time dateTime={entry.lastPlayedAt}>
                                        {formatDate(entry.lastPlayedAt)}
                                    </time>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
}
