import type { UnlockedAchievement } from 'common/achievements';
import type { GameSummary } from 'common/gameManifest';
import { describe, expect, it } from 'vitest';
import { groupAchievements } from '../../../src/account/logic/profileAchievements';

const games = [
    {
        id: 'coucou',
        name: 'Coucou',
        achievements: [
            { id: 'first', name: 'First', description: 'Say hi.' },
            { id: 'many', name: 'Many', description: 'Say hi ten times.' },
            { id: 'never', name: 'Never', description: 'Unreached.' },
        ],
    },
    { id: 'other', name: 'Other', achievements: [{ id: 'x', name: 'X', description: 'D' }] },
] as unknown as GameSummary[];

function unlock(gameId: string, achievementId: string, unlockedAt: string): UnlockedAchievement {
    return { gameId, achievementId, unlockedAt };
}

describe('groupAchievements', () => {
    it('returns no group for no unlock', () => {
        expect(groupAchievements(games, [])).toEqual([]);
    });

    it('groups by game with unlocked and total counts, only for games with unlocks', () => {
        const groups = groupAchievements(games, [
            unlock('coucou', 'first', '2026-01-01T00:00:00Z'),
        ]);
        expect(groups).toHaveLength(1);
        expect(groups[0]).toMatchObject({
            gameId: 'coucou',
            gameName: 'Coucou',
            unlockedCount: 1,
            total: 3,
        });
        expect(groups[0]?.items[0]).toEqual({
            id: 'first',
            name: 'First',
            description: 'Say hi.',
            unlockedAt: '2026-01-01T00:00:00Z',
        });
    });

    it('sorts items and groups newest first', () => {
        const groups = groupAchievements(games, [
            unlock('coucou', 'first', '2026-01-01T00:00:00Z'),
            unlock('other', 'x', '2026-03-01T00:00:00Z'),
            unlock('coucou', 'many', '2026-02-01T00:00:00Z'),
        ]);
        expect(groups.map((group) => group.gameId)).toEqual(['other', 'coucou']);
        expect(groups[1]?.items.map((item) => item.id)).toEqual(['many', 'first']);
    });

    it('falls back to the id when the game left the catalogue', () => {
        const groups = groupAchievements(games, [unlock('gone', 'a', '2026-01-01T00:00:00Z')]);
        expect(groups[0]).toMatchObject({
            gameName: 'gone (no longer available)',
            total: 0,
            unlockedCount: 1,
        });
        expect(groups[0]?.items[0]).toMatchObject({ name: 'a', description: '' });
    });

    it('uses the raw id for an achievement removed from the manifest', () => {
        const groups = groupAchievements(games, [unlock('coucou', 'old', '2026-01-01T00:00:00Z')]);
        expect(groups[0]?.items[0]).toMatchObject({ name: 'old', description: '' });
        expect(groups[0]?.total).toBe(3);
    });

    it('uses the game id while the catalogue is loading', () => {
        const groups = groupAchievements(null, [unlock('coucou', 'first', '2026-01-01T00:00:00Z')]);
        expect(groups[0]).toMatchObject({ gameName: 'coucou', total: 0 });
    });
});
