export const LATENCY_PINGS_PER_SECOND = 20;

export function createRateLimiter(
    maxPerSecond: number,
    now: () => number = Date.now,
): { consumeToken(): boolean } {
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
