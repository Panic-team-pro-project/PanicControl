import { type ErrorCode, ErrorCodes } from 'common/events';
import type { Ack } from './realtime.types.js';

const defaultMessages: Record<ErrorCode, string> = {
    [ErrorCodes.notConsole]: 'Only the console can do this',
    [ErrorCodes.notHost]: 'Only the host can do this',
    [ErrorCodes.notInRoom]: 'You are not in a room',
    [ErrorCodes.invalidPayload]: 'Invalid payload',
    [ErrorCodes.noGameSelected]: 'No game is selected',
    [ErrorCodes.gameAlreadyRunning]: 'A game is already running',
    [ErrorCodes.noGameRunning]: 'No game is running',
    [ErrorCodes.notEnoughPlayers]: 'Not enough players for this game',
    [ErrorCodes.tooManyPlayers]: 'Too many players for this game',
    [ErrorCodes.playerNotFound]: 'Player not found',
    [ErrorCodes.playerDisconnected]: 'Player is disconnected',
    [ErrorCodes.componentNotAllowed]: 'A component is not declared by the game',
    [ErrorCodes.unknownAchievement]: 'This achievement is not declared by the game',
};

export function replyOk(ack: unknown): void {
    if (typeof ack === 'function') {
        (ack as Ack)({ ok: true });
    }
}

export function replyError(
    ack: unknown,
    code: ErrorCode,
    message = defaultMessages[code],
): undefined {
    if (typeof ack === 'function') {
        (ack as Ack)({ ok: false, error: { code, message } });
    }
    return undefined;
}

export function ignore(event: string, reason: string): void {
    console.warn(`⚠️ ${event} ignoré : ${reason}`);
}
