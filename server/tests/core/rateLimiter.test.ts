import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../../src/core/rateLimiter.js';

function takeAll(limiter: { consumeToken(): boolean }, attempts: number): number {
    let taken = 0;
    for (let i = 0; i < attempts; i++) {
        if (limiter.consumeToken()) taken++;
    }
    return taken;
}

describe('createRateLimiter', () => {
    it('allows exactly the capacity at once, then refuses', () => {
        const limiter = createRateLimiter(20, () => 1000);
        expect(takeAll(limiter, 20)).toBe(20);
        expect(limiter.consumeToken()).toBe(false);
    });

    it('refills fully after one second', () => {
        let time = 0;
        const limiter = createRateLimiter(20, () => time);
        takeAll(limiter, 20);
        time += 1000;
        expect(takeAll(limiter, 25)).toBe(20);
    });

    it('refills partially: 50 ms gives one token with 20 per second', () => {
        let time = 0;
        const limiter = createRateLimiter(20, () => time);
        takeAll(limiter, 20);
        time += 50;
        expect(limiter.consumeToken()).toBe(true);
        expect(limiter.consumeToken()).toBe(false);
    });

    it('does not refill before a whole token is available', () => {
        let time = 0;
        const limiter = createRateLimiter(20, () => time);
        takeAll(limiter, 20);
        time += 40;
        expect(limiter.consumeToken()).toBe(false);
    });

    it('never exceeds its capacity after a long idle', () => {
        let time = 0;
        const limiter = createRateLimiter(20, () => time);
        takeAll(limiter, 5);
        time += 3_600_000;
        expect(takeAll(limiter, 50)).toBe(20);
    });
});
