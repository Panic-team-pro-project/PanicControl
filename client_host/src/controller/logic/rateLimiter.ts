export interface RateLimiter<T> {
    push(value: T): void;
    cancel(): void;
    restart(): void;
}

export function createRateLimiter<T>(
    send: (value: T) => void,
    intervalMs: number,
    merge: (queued: T, next: T) => T = (_queued, next) => next,
): RateLimiter<T> {
    let lastSent = 0;
    let pending: { value: T } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    function cancel(): void {
        if (timer !== null) {
            clearTimeout(timer);
        }
        timer = null;
        pending = null;
    }

    function flush(): void {
        timer = null;
        const next = pending;
        pending = null;
        if (next) {
            lastSent = Date.now();
            send(next.value);
        }
    }

    return {
        push(value) {
            const merged = pending ? merge(pending.value, value) : value;
            const wait = intervalMs - (Date.now() - lastSent);
            if (wait <= 0) {
                cancel();
                pending = { value: merged };
                flush();
                return;
            }

            pending = { value: merged };
            timer ??= setTimeout(flush, wait);
        },
        cancel,
        restart() {
            cancel();
            lastSent = Date.now();
        },
    };
}
