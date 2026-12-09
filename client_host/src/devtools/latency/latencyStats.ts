import type { LatencyStats, LatencyStatus, LatencySummary } from './latency.types';
export const latencyWindow = 10;
export const objectiveMs = 100;
export const serverKey = '__server__';

export const emptyStats: LatencyStats = { attempts: [] };

function push(stats: LatencyStats, attempt: number | null): LatencyStats {
    return { attempts: [...stats.attempts, attempt].slice(-latencyWindow) };
}

export function addSample(stats: LatencyStats, rttMs: number): LatencyStats {
    return push(stats, rttMs);
}

export function addLoss(stats: LatencyStats): LatencyStats {
    return push(stats, null);
}

export function summarize(stats: LatencyStats): LatencySummary {
    const { attempts } = stats;
    if (attempts.length === 0) {
        return {
            last: null,
            lastLost: false,
            average: null,
            max: null,
            estimate: null,
            losses: 0,
            status: 'unknown',
        };
    }

    const samples = attempts.filter((value): value is number => value !== null);
    const last = attempts[attempts.length - 1] ?? null;
    const average =
        samples.length > 0 ? samples.reduce((sum, value) => sum + value, 0) / samples.length : null;
    const estimate = average === null ? null : average / 2;
    const slow = last === null || estimate === null || estimate >= objectiveMs;
    return {
        last,
        lastLost: last === null,
        average,
        max: samples.length > 0 ? Math.max(...samples) : null,
        estimate,
        losses: attempts.length - samples.length,
        status: slow ? 'slow' : 'ok',
    };
}

function isWorse(a: LatencySummary, b: LatencySummary): boolean {
    if (a.status !== b.status) {
        return a.status === 'slow';
    }

    return (a.estimate ?? Infinity) > (b.estimate ?? Infinity);
}

export function worst(summaries: readonly LatencySummary[]): LatencySummary | null {
    let result: LatencySummary | null = null;

    for (const summary of summaries) {
        if (summary.status === 'unknown') {
            continue;
        }
        if (result === null || isWorse(summary, result)) {
            result = summary;
        }
    }

    return result;
}

export function prune(
    map: Readonly<Record<string, LatencyStats>>,
    playerIds: readonly string[],
): Record<string, LatencyStats> {
    const kept: Record<string, LatencyStats> = {};

    for (const [key, stats] of Object.entries(map)) {
        if (key === serverKey || playerIds.includes(key)) {
            kept[key] = stats;
        }
    }

    return kept;
}

export function formatMs(value: number | null): string {
    return value === null ? '—' : `${Math.round(value)} ms`;
}

export function formatAttempt(summary: LatencySummary, value: number | null): string {
    return summary.lastLost ? 'perdu' : formatMs(value);
}

export function statusLabel(status: LatencyStatus): string {
    if (status === 'ok') {
        return 'OK';
    }

    if (status === 'slow') {
        return 'Lent';
    }

    return '—';
}
