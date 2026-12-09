import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRateLimiter } from '../../../src/controller/logic/rateLimiter';

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
});

afterEach(() => {
    vi.useRealTimers();
});

describe('createRateLimiter', () => {
    it('sends the first value at once, then the latest one after the interval', () => {
        const sent: number[] = [];
        const limiter = createRateLimiter((value: number) => sent.push(value), 50);

        limiter.push(1);
        limiter.push(2);
        limiter.push(3);
        expect(sent).toEqual([1]);

        vi.advanceTimersByTime(50);
        expect(sent).toEqual([1, 3]);
    });

    it('merges the waiting values when asked', () => {
        const sent: number[] = [];
        const limiter = createRateLimiter(
            (value: number) => sent.push(value),
            50,
            (a, b) => a + b,
        );

        limiter.push(1);
        limiter.push(2);
        limiter.push(3);
        vi.advanceTimersByTime(50);

        expect(sent).toEqual([1, 5]);
    });

    it('drops the waiting value on cancel', () => {
        const sent: number[] = [];
        const limiter = createRateLimiter((value: number) => sent.push(value), 50);

        limiter.push(1);
        limiter.push(2);
        limiter.cancel();
        vi.advanceTimersByTime(100);

        expect(sent).toEqual([1]);
    });

    it('waits a full interval after a restart', () => {
        const sent: number[] = [];
        const limiter = createRateLimiter((value: number) => sent.push(value), 50);

        limiter.restart();
        limiter.push(1);
        expect(sent).toEqual([]);

        vi.advanceTimersByTime(50);
        expect(sent).toEqual([1]);
    });
});
