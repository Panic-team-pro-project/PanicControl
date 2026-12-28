import type { GameStats, HistoryEntry } from 'common/accounts';
import type { GameSummary } from 'common/gameManifest';
import type { StatsSummary } from '../account.types';

const percentFormat = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function summarizeStats(stats: GameStats[]): StatsSummary {
    let played = 0;
    let wins = 0;
    let most: GameStats | null = null;

    for (const entry of stats) {
        played += entry.played;
        wins += entry.wins;
        if (
            most === null ||
            entry.played > most.played ||
            (entry.played === most.played &&
                Date.parse(entry.lastPlayedAt) > Date.parse(most.lastPlayedAt))
        ) {
            most = entry;
        }
    }

    return {
        played,
        wins,
        winRate: played === 0 ? null : wins / played,
        mostPlayedGameId: most === null ? null : most.gameId,
    };
}

export function latestFirst(history: HistoryEntry[]): HistoryEntry[] {
    return [...history].reverse();
}

export function gameName(games: GameSummary[] | null, id: string): string {
    if (games === null) {
        return id;
    }

    return games.find((game) => game.id === id)?.name ?? `${id} (no longer available)`;
}

export function formatWinRate(rate: number | null): string {
    return rate === null ? '—' : percentFormat.format(rate);
}

export function formatDate(iso: string): string {
    return dateFormat.format(new Date(iso));
}
