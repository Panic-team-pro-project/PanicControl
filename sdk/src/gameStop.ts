import { type GameStopReason, isGameStopReason } from 'common/gameStop';

export function readStopReason(payload: unknown): GameStopReason {
    if (typeof payload === 'object' && payload !== null && 'reason' in payload) {
        const { reason } = payload;
        if (isGameStopReason(reason)) {
            return reason;
        }
    }

    return 'stopped';
}
