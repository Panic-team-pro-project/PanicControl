export interface RateLimiter {
    consumeToken(): boolean;
}

export function createRateLimiter(maxPerSecond: number, now: () => number = Date.now): RateLimiter {
    let tokens = maxPerSecond;
    let last = now();

    return {
        consumeToken(): boolean {
            const current = now();
            const elapsedSeconds = Math.max(0, current - last) / 1000;
            last = current;
            tokens = Math.min(maxPerSecond, tokens + elapsedSeconds * maxPerSecond);
            if (tokens < 1) {
                return false;
            }

            tokens -= 1;

            return true;
        },
    };
}
