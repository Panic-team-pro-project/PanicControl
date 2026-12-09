import type { GameStopReason } from 'sdk';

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
