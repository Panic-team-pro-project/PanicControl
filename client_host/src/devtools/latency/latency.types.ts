export type LatencyState = Readonly<Record<string, LatencyStats>>;

export interface LatencyStats {
    attempts: readonly (number | null)[];
}

export type LatencyStatus = 'ok' | 'slow' | 'unknown';

export interface LatencySummary {
    last: number | null;
    lastLost: boolean;
    average: number | null;
    max: number | null;
    estimate: number | null;
    losses: number;
    status: LatencyStatus;
}
