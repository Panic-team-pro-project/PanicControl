import type { JSX } from 'react';
import type { UnlockedAchievement } from 'common/achievements';
import type { GameSummary } from 'common/gameManifest';
import { groupAchievements } from '../logic/profileAchievements';
import { formatDate } from '../logic/profileStats';

interface PlayerAchievementsProps {
    games: GameSummary[] | null;
    achievements: UnlockedAchievement[];
}

export default function PlayerAchievements({
    games,
    achievements,
}: PlayerAchievementsProps): JSX.Element {
    const groups = groupAchievements(games, achievements);

    if (groups.length === 0) {
        return <p>No achievements unlocked yet.</p>;
    }

    return (
        <>
            {groups.map((group) => (
                <section key={group.gameId} className="achievement-group">
                    <h3>
                        {group.total === 0
                            ? group.gameName
                            : `${group.gameName} — ${group.unlockedCount}/${group.total}`}
                    </h3>
                    <ul>
                        {group.items.map((item) => (
                            <li key={item.id}>
                                <strong>{item.name}</strong>
                                {item.description !== '' && <> — {item.description}</>}
                                <br />
                                Unlocked{' '}
                                <time dateTime={item.unlockedAt}>
                                    {formatDate(item.unlockedAt)}
                                </time>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </>
    );
}
