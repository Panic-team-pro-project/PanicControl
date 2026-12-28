import type { GameStopReason } from './gameStop.js';

export interface StopGamePayload {
    reason?: GameStopReason;
}

export interface GameStoppedPayload {
    reason: GameStopReason;
}
