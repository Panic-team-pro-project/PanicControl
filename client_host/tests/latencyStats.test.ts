import { describe, expect, it } from 'vitest';
import {
    EMPTY_STATS,
    SERVER_KEY,
    WINDOW,
    addLoss,
    addSample,
    formatAttempt,
    formatMs,
    prune,
    statusLabel,
    summarize,
    worst,
} from '../src/devtools/latency/latencyStats';
import type { LatencyStats } from '../src/devtools/latency/latencyStats';

function withSamples(...values: number[]): LatencyStats {
    return values.reduce(addSample, EMPTY_STATS);
}

describe('addSample', () => {
    it('keeps only the last attempts of the window', () => {
        const stats = withSamples(...Array.from({ length: WINDOW + 5 }, (_, i) => i));
        expect(stats.attempts).toHaveLength(WINDOW);
        expect(stats.attempts[0]).toBe(5);
        expect(stats.attempts.at(-1)).toBe(WINDOW + 4);
    });

    it('does not mutate the previous stats', () => {
        addSample(EMPTY_STATS, 10);
        expect(EMPTY_STATS.attempts).toEqual([]);
    });
});

describe('addLoss', () => {
    it('records a loss as an attempt without changing the average of the successes', () => {
        const stats = addLoss(addLoss(withSamples(40, 60)));
        expect(stats.attempts).toEqual([40, 60, null, null]);
        expect(summarize(stats)).toMatchObject({ average: 50, max: 60, losses: 2 });
    });
});

describe('summarize', () => {
    it('computes last, average, max and the estimate (average / 2)', () => {
        expect(summarize(withSamples(20, 100, 60))).toEqual({
            last: 60,
            lastLost: false,
            average: 60,
            max: 100,
            estimate: 30,
            losses: 0,
            status: 'ok',
        });
    });

    it('is ok just under the objective and slow at the objective', () => {
        expect(summarize(withSamples(198)).status).toBe('ok');
        expect(summarize(withSamples(200)).status).toBe('slow');
    });

    it('is unknown without any attempt', () => {
        expect(summarize(EMPTY_STATS)).toEqual({
            last: null,
            lastLost: false,
            average: null,
            max: null,
            estimate: null,
            losses: 0,
            status: 'unknown',
        });
    });

    it('is slow when the latest attempt is lost after a success, and last shows perdu', () => {
        const summary = summarize(addLoss(withSamples(20, 20)));
        expect(summary).toMatchObject({ last: null, lastLost: true, average: 20, status: 'slow' });
        expect(formatAttempt(summary, summary.last)).toBe('perdu');
    });

    it('forgets old losses once 10 newer attempts are in the window', () => {
        const lossy = addLoss(addLoss(EMPTY_STATS));
        expect(summarize(lossy).losses).toBe(2);
        const stats = Array.from({ length: WINDOW }, () => 20).reduce(addSample, lossy);
        expect(stats.attempts).toHaveLength(WINDOW);
        expect(summarize(stats)).toMatchObject({ losses: 0, status: 'ok' });
    });

    it('is slow with a null average when every attempt is lost', () => {
        expect(summarize(addLoss(addLoss(EMPTY_STATS)))).toEqual({
            last: null,
            lastLost: true,
            average: null,
            max: null,
            estimate: null,
            losses: 2,
            status: 'slow',
        });
    });
});

describe('worst', () => {
    it('picks the highest estimate and ignores unknown ones', () => {
        const slow = summarize(withSamples(300));
        const fast = summarize(withSamples(20));
        expect(worst([fast, summarize(EMPTY_STATS), slow])).toBe(slow);
    });

    it('puts a player whose every attempt is lost before a slow one', () => {
        const lost = summarize(addLoss(EMPTY_STATS));
        const slow = summarize(withSamples(300));
        expect(worst([slow, lost])).toBe(lost);
    });

    it('puts a player whose latest attempt is lost before an ok one with a higher estimate', () => {
        const latestLost = summarize(addLoss(withSamples(40)));
        const ok = summarize(withSamples(80));
        expect(worst([ok, latestLost])).toBe(latestLost);
    });

    it('returns null when nothing is known', () => {
        expect(worst([])).toBeNull();
        expect(worst([summarize(EMPTY_STATS)])).toBeNull();
    });
});

describe('prune', () => {
    it('removes absent players and keeps the server key', () => {
        const map = { [SERVER_KEY]: EMPTY_STATS, a: EMPTY_STATS, b: EMPTY_STATS };
        expect(Object.keys(prune(map, ['b']))).toEqual([SERVER_KEY, 'b']);
    });
});

describe('formatMs', () => {
    it('rounds to an integer', () => {
        expect(formatMs(41.6)).toBe('42 ms');
        expect(formatMs(0)).toBe('0 ms');
    });

    it('shows a dash when unknown', () => {
        expect(formatMs(null)).toBe('—');
    });
});

describe('statusLabel', () => {
    it('writes the status in French', () => {
        expect(statusLabel('ok')).toBe('OK');
        expect(statusLabel('slow')).toBe('Lent');
        expect(statusLabel('unknown')).toBe('—');
    });
});
