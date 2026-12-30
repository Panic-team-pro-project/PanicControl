import type { LeaderboardEntry, LeaderboardMode, LeaderboardResponse } from 'common/leaderboard';

export function valueHeader(mode: LeaderboardMode): string {
    return mode === 'score' ? 'Best score' : 'Wins';
}

export function formatEntryValue(entry: LeaderboardEntry, mode: LeaderboardMode): string {
    return String(mode === 'score' ? (entry.bestScore ?? 0) : entry.wins);
}

export function ownRowBelow(response: LeaderboardResponse): LeaderboardEntry | null {
    const { me, entries } = response;
    if (me === null || entries.some((entry) => entry.isMe)) {
        return null;
    }

    return me;
}
