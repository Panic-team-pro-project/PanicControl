import type { JSX } from 'react';
import { UserRound } from 'lucide-react';
import type { LeaderboardEntry, LeaderboardResponse } from 'common/leaderboard';
import { avatarImageUrl } from '../logic/avatars';
import { formatEntryValue, ownRowBelow, valueHeader } from '../logic/leaderboard';
import { formatWinRate } from '../logic/profileStats';

const captions = {
    score: 'Top 10 — ranked by best score',
    wins: 'Top 10 — ranked by wins, then win rate (from 5 games)',
};

function Row({
    entry,
    mode,
}: {
    entry: LeaderboardEntry;
    mode: LeaderboardResponse['mode'];
}): JSX.Element {
    return (
        <tr
            className={entry.isMe ? 'leaderboard-own-row' : undefined}
            aria-current={entry.isMe ? 'true' : undefined}
        >
            <td className="account-num">{entry.rank}</td>
            <th scope="row">
                <span className="leaderboard-player">
                    {entry.avatar === null ? (
                        <UserRound className="leaderboard-avatar" aria-hidden="true" />
                    ) : (
                        <img
                            className="leaderboard-avatar"
                            src={avatarImageUrl(entry.avatar)}
                            alt=""
                        />
                    )}
                    <span>
                        {entry.nickname}
                        {entry.isMe ? ' (you)' : ''}
                    </span>
                </span>
            </th>
            <td className="account-num">{formatEntryValue(entry, mode)}</td>
            <td className="account-num">{entry.played}</td>
            <td className="account-num">{formatWinRate(entry.winRate)}</td>
        </tr>
    );
}

export default function LeaderboardTable({
    response,
}: {
    response: LeaderboardResponse;
}): JSX.Element {
    const below = ownRowBelow(response);

    return (
        <>
            {response.entries.length === 0 ? (
                <p>No ranked players yet.</p>
            ) : (
                <div className="account-table-scroll">
                    <table className="account-table">
                        <caption>{captions[response.mode]}</caption>
                        <thead>
                            <tr>
                                <th scope="col">Rank</th>
                                <th scope="col">Player</th>
                                <th scope="col" className="account-num">
                                    {valueHeader(response.mode)}
                                </th>
                                <th scope="col" className="account-num">
                                    Games
                                </th>
                                <th scope="col" className="account-num">
                                    Win rate
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {response.entries.map((entry) => (
                                <Row key={entry.rank} entry={entry} mode={response.mode} />
                            ))}
                        </tbody>
                        {below !== null && (
                            <tbody>
                                <tr className="leaderboard-separator">
                                    <th scope="rowgroup" colSpan={5}>
                                        Your position
                                    </th>
                                </tr>
                                <Row entry={below} mode={response.mode} />
                            </tbody>
                        )}
                    </table>
                </div>
            )}
            {response.me === null && <p>You are not ranked yet for this game.</p>}
        </>
    );
}
