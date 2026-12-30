import type { GameStats, HistoryEntry } from 'common/accounts';
import type { GameSummary } from 'common/gameManifest';
import { describe, expect, it } from 'vitest';
import {
    formatDate,
    formatWinRate,
    gameName,
    latestFirst,
    summarizeStats,
} from '../../../src/account/logic/profileStats';

function stat(gameId: string, played: number, wins: number, lastPlayedAt: string): GameStats {
    return { gameId, played, wins, lastPlayedAt };
}

describe('summarizeStats', () => {
    it('sums played and wins and computes the win rate', () => {
        const summary = summarizeStats([
            stat('a', 3, 1, '2026-01-01T00:00:00.000Z'),
            stat('b', 1, 1, '2026-01-02T00:00:00.000Z'),
        ]);
        expect(summary).toMatchObject({ played: 4, wins: 2, winRate: 0.5 });
    });

    it('returns a null rate and no favourite for an empty list', () => {
        expect(summarizeStats([])).toEqual({
            played: 0,
            wins: 0,
            winRate: null,
            mostPlayedGameId: null,
        });
    });

    it('returns a null rate when nothing was played', () => {
        expect(summarizeStats([stat('a', 0, 0, '2026-01-01T00:00:00.000Z')]).winRate).toBeNull();
    });

    it('picks the most played game', () => {
        const summary = summarizeStats([
            stat('a', 2, 0, '2026-01-05T00:00:00.000Z'),
            stat('b', 5, 0, '2026-01-01T00:00:00.000Z'),
        ]);
        expect(summary.mostPlayedGameId).toBe('b');
    });

    it('breaks a tie with the most recent play', () => {
        const summary = summarizeStats([
            stat('a', 2, 0, '2026-01-01T00:00:00.000Z'),
            stat('b', 2, 0, '2026-01-03T00:00:00.000Z'),
            stat('c', 2, 0, '2026-01-02T00:00:00.000Z'),
        ]);
        expect(summary.mostPlayedGameId).toBe('b');
    });
});

describe('latestFirst', () => {
    const history: HistoryEntry[] = [
        { gameId: 'a', endedAt: '2026-01-01T00:00:00.000Z', won: true },
        { gameId: 'b', endedAt: '2026-01-02T00:00:00.000Z', won: false },
    ];

    it('puts the most recent entry first without mutating the input', () => {
        const sorted = latestFirst(history);
        expect(sorted.map((entry) => entry.gameId)).toEqual(['b', 'a']);
        expect(history.map((entry) => entry.gameId)).toEqual(['a', 'b']);
    });

    it('handles an empty history', () => {
        expect(latestFirst([])).toEqual([]);
    });
});

describe('gameName', () => {
    const games = [{ id: 'a', name: 'Alpha' }] as unknown as GameSummary[];

    it('uses the catalogue name', () => {
        expect(gameName(games, 'a')).toBe('Alpha');
    });

    it('flags an id missing from a loaded catalogue', () => {
        expect(gameName(games, 'zz')).toBe('zz (no longer available)');
    });

    it('returns the bare id while the catalogue is not loaded', () => {
        expect(gameName(null, 'zz')).toBe('zz');
    });
});

describe('formatters', () => {
    it('formats a win rate as a rounded percentage, or a dash', () => {
        expect(formatWinRate(2 / 3)).toMatch(/^67\s?%$/);
        expect(formatWinRate(null)).toBe('—');
    });

    it('formats an ISO date', () => {
        expect(formatDate('2026-01-02T10:30:00.000Z')).toContain('2026');
    });
});
