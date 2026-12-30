import type { LeaderboardEntry, LeaderboardResponse } from 'common/leaderboard';
import { describe, expect, it } from 'vitest';
import { formatEntryValue, ownRowBelow, valueHeader } from '../../../src/account/logic/leaderboard';

function entry(
    rank: number,
    isMe: boolean,
    extra: Partial<LeaderboardEntry> = {},
): LeaderboardEntry {
    return {
        rank,
        nickname: `P${rank}`,
        avatar: null,
        played: 6,
        wins: 3,
        winRate: 0.5,
        isMe,
        ...extra,
    };
}

function response(entries: LeaderboardEntry[], me: LeaderboardEntry | null): LeaderboardResponse {
    return { gameId: 'g', mode: 'score', entries, me };
}

describe('valueHeader', () => {
    it('names the value column after the mode', () => {
        expect(valueHeader('score')).toBe('Best score');
        expect(valueHeader('wins')).toBe('Wins');
    });
});

describe('formatEntryValue', () => {
    it('uses the best score in score mode and wins in wins mode', () => {
        const row = entry(1, false, { bestScore: 120, wins: 4 });
        expect(formatEntryValue(row, 'score')).toBe('120');
        expect(formatEntryValue(row, 'wins')).toBe('4');
    });
});

describe('ownRowBelow', () => {
    it('is null when the player has no row', () => {
        expect(ownRowBelow(response([entry(1, false)], null))).toBeNull();
    });

    it('is null when the player already appears in the top', () => {
        const mine = entry(2, true);
        expect(ownRowBelow(response([entry(1, false), mine], mine))).toBeNull();
    });

    it('returns the own row when it is outside the top', () => {
        const mine = entry(14, true);
        expect(ownRowBelow(response([entry(1, false)], mine))).toBe(mine);
    });
});
