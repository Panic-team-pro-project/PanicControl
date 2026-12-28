import type { JSX } from 'react';
import type { HistoryEntry } from 'common/accounts';
import type { GameSummary } from 'common/gameManifest';
import { formatDate, gameName, latestFirst } from '../logic/profileStats';

interface MatchHistoryProps {
    history: HistoryEntry[];
    games: GameSummary[] | null;
}

export default function MatchHistory({ history, games }: MatchHistoryProps): JSX.Element {
    if (history.length === 0) {
        return <p>No matches played yet.</p>;
    }

    return (
        <div className="account-table-scroll">
            <table className="account-table">
                <caption>Last 50 matches, most recent first</caption>
                <thead>
                    <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Game</th>
                        <th scope="col">Result</th>
                        <th scope="col" className="account-num">
                            Score
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {latestFirst(history).map((entry, index) => (
                        <tr key={`${index}-${entry.endedAt}`}>
                            <td>
                                <time dateTime={entry.endedAt}>{formatDate(entry.endedAt)}</time>
                            </td>
                            <td>{gameName(games, entry.gameId)}</td>
                            <td>{entry.won ? 'Won' : 'Lost'}</td>
                            <td className="account-num">{entry.score ?? '—'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
