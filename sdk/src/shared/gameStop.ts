import { type GameStopReason, isGameStopReason } from 'common/gameStop';

// Reason of a `game_stopped` event: `stopped` when it is missing or unknown
export function readStopReason(payload: unknown): GameStopReason {
    if (typeof payload === 'object' && payload !== null && 'reason' in payload) {
        const { reason } = payload;
        if (isGameStopReason(reason)) {
            return reason;
        }
    }

    return 'stopped';
}
