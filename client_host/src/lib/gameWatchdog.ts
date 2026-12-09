import type { GameStopReason } from 'sdk';

export const GAME_LOAD_TIMEOUT_MS = 15_000;
export const GAME_PING_INTERVAL_MS = 5_000;
export const GAME_MAX_MISSED_PINGS = 3;

export type GameFailureReason = Exclude<GameStopReason, 'stopped'>;

export interface GameWatchdogOptions {
    loadTimeoutMs?: number;
    pingIntervalMs?: number;
    maxMissedPings?: number;
    sendPing: () => void;
    onFailure: (reason: GameFailureReason) => void;
}

export interface GameWatchdog {
    frameLoaded(): void;
    ready(): void;
    pong(): void;
    pause(): void;
    resume(): void;
    dispose(): void;
}

export function createGameWatchdog(options: GameWatchdogOptions): GameWatchdog {
    const {
        loadTimeoutMs = GAME_LOAD_TIMEOUT_MS,
        pingIntervalMs = GAME_PING_INTERVAL_MS,
        maxMissedPings = GAME_MAX_MISSED_PINGS,
        sendPing,
        onFailure,
    } = options;

    let loadTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let isReady = false;
    let done = false;
    let outstanding = 0;

    function clearAll(): void {
        if (loadTimer !== null) clearTimeout(loadTimer);
        if (heartbeat !== null) clearInterval(heartbeat);
        loadTimer = null;
        heartbeat = null;
    }

    function fail(reason: GameFailureReason): void {
        if (done) return;

        done = true;
        clearAll();
        onFailure(reason);
    }

    function tick(): void {
        if (outstanding >= maxMissedPings) {
            fail('crashed');
            return;
        }

        outstanding += 1;
        sendPing();
    }

    function startHeartbeat(): void {
        if (heartbeat !== null) clearInterval(heartbeat);
        outstanding = 0;
        heartbeat = setInterval(tick, pingIntervalMs);
    }

    return {
        frameLoaded() {
            if (done || isReady || loadTimer !== null) return;

            loadTimer = setTimeout(() => {
                loadTimer = null;
                fail('timeout');
            }, loadTimeoutMs);
        },
        ready() {
            if (done) return;

            isReady = true;
            if (loadTimer !== null) {
                clearTimeout(loadTimer);
                loadTimer = null;
            }
            startHeartbeat();
        },
        pong() {
            if (!done) outstanding = 0;
        },
        pause() {
            if (done || heartbeat === null) return;

            clearInterval(heartbeat);
            heartbeat = null;
        },
        resume() {
            if (done || !isReady || heartbeat !== null) return;

            startHeartbeat();
        },
        dispose() {
            done = true;
            clearAll();
        },
    };
}
