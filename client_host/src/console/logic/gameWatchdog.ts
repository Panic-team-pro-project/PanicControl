import type { GameFailureReason, GameWatchdog, GameWatchdogOptions } from './gameWatchdog.types';

export const defaultLoadTimeoutMs = 15_000;
export const gamePingIntervalMs = 5_000;
export const gameMaxMissedPings = 3;

export function createGameWatchdog(options: GameWatchdogOptions): GameWatchdog {
    return new HeartbeatWatchdog(options);
}

class HeartbeatWatchdog implements GameWatchdog {
    private readonly loadTimeoutMs: number;
    private readonly pingIntervalMs: number;
    private readonly maxMissedPings: number;
    private loadTimer: ReturnType<typeof setTimeout> | null = null;
    private heartbeat: ReturnType<typeof setInterval> | null = null;
    private isReady = false;
    private done = false;
    private outstanding = 0;
    private readonly options: GameWatchdogOptions;

    constructor(options: GameWatchdogOptions) {
        this.options = options;
        this.loadTimeoutMs = options.loadTimeoutMs ?? defaultLoadTimeoutMs;
        this.pingIntervalMs = options.pingIntervalMs ?? gamePingIntervalMs;
        this.maxMissedPings = options.maxMissedPings ?? gameMaxMissedPings;
    }

    frameLoaded(): void {
        if (this.done || this.isReady || this.loadTimer !== null) {
            return;
        }

        this.loadTimer = setTimeout(() => {
            this.loadTimer = null;
            this.fail('timeout');
        }, this.loadTimeoutMs);
    }

    ready(): void {
        if (this.done) {
            return;
        }

        this.isReady = true;
        this.clearLoadTimer();
        this.startHeartbeat();
    }

    pong(): void {
        if (!this.done) {
            this.outstanding = 0;
        }
    }

    pause(): void {
        if (!this.done) {
            this.stopHeartbeat();
        }
    }

    resume(): void {
        if (this.done || !this.isReady || this.heartbeat !== null) {
            return;
        }

        this.startHeartbeat();
    }

    dispose(): void {
        this.done = true;
        this.clearLoadTimer();
        this.stopHeartbeat();
    }

    private fail(reason: GameFailureReason): void {
        if (this.done) {
            return;
        }

        this.dispose();
        this.options.onFailure(reason);
    }

    private tick(): void {
        if (this.outstanding >= this.maxMissedPings) {
            this.fail('crashed');
            return;
        }

        this.outstanding += 1;
        this.options.sendPing();
    }

    private startHeartbeat(): void {
        this.stopHeartbeat();
        this.outstanding = 0;
        this.heartbeat = setInterval(() => this.tick(), this.pingIntervalMs);
    }

    private stopHeartbeat(): void {
        if (this.heartbeat !== null) {
            clearInterval(this.heartbeat);
            this.heartbeat = null;
        }
    }

    private clearLoadTimer(): void {
        if (this.loadTimer !== null) {
            clearTimeout(this.loadTimer);
            this.loadTimer = null;
        }
    }
}
