import type { UnlockedAchievement } from 'common/achievements';
import type { GameSummary } from 'common/gameManifest';
import type { AchievementGroup } from '../account.types';
import { gameName } from './profileStats';

/**
 * Groups unlocked achievements by game, keeping only games with at least one unlock.
 * Items are sorted newest first; groups are sorted by their most recent unlock, newest first.
 * Names and descriptions come from the catalogue; an achievement no longer declared keeps its
 * raw id as name.
 */
export function groupAchievements(
    games: GameSummary[] | null,
    unlocked: UnlockedAchievement[],
): AchievementGroup[] {
    const byGame = new Map<string, UnlockedAchievement[]>();

    for (const entry of unlocked) {
        byGame.set(entry.gameId, [...(byGame.get(entry.gameId) ?? []), entry]);
    }

    const groups = [...byGame].map(([gameId, entries]): AchievementGroup => {
        const declared = games?.find((game) => game.id === gameId)?.achievements ?? [];
        const items = [...entries]
            .sort((a, b) => Date.parse(b.unlockedAt) - Date.parse(a.unlockedAt))
            .map((entry) => {
                const definition = declared.find((item) => item.id === entry.achievementId);

                return {
                    id: entry.achievementId,
                    name: definition?.name ?? entry.achievementId,
                    description: definition?.description ?? '',
                    unlockedAt: entry.unlockedAt,
                };
            });

        return {
            gameId,
            gameName: gameName(games, gameId),
            unlockedCount: items.length,
            total: declared.length,
            items,
        };
    });

    return groups.sort(
        (a, b) =>
            Date.parse(b.items[0]?.unlockedAt ?? '') - Date.parse(a.items[0]?.unlockedAt ?? ''),
    );
}
