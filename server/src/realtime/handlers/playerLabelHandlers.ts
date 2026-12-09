import type { Socket } from 'socket.io';
import { ErrorCodes, ServerEvents } from 'common/events';
import { isPlainObject } from 'common/validation';
import { checkLabel } from '../../core/messagePayload.js';
import { replyError, replyOk } from '../acks.js';
import { requireConsoleInGame } from '../guards.js';
import type { RealtimeManager } from '../realtimeManager.js';

type LabelField = 'role' | 'status';

function setPlayerLabel(
    realtime: RealtimeManager,
    socket: Socket,
    field: LabelField,
    payload: unknown,
    ack: unknown,
): void {
    const sender = requireConsoleInGame(realtime, socket, ack);
    if (!sender) {
        return;
    }

    const playerId = isPlainObject(payload) ? payload.playerId : undefined;
    const label = checkLabel(isPlainObject(payload) ? payload[field] : undefined);
    if (typeof playerId !== 'string' || !label.ok) {
        return replyError(ack, ErrorCodes.invalidPayload, `Invalid ${field} payload`);
    }

    const player = sender.room.findPlayer(playerId);
    if (!player) {
        return replyError(ack, ErrorCodes.playerNotFound);
    }

    player[field] = label.value;
    if (player.isConnected) {
        realtime.emitPlayerState(player);
    }

    realtime.emitPlayers(sender.room);
    replyOk(ack);
}

export function registerPlayerLabelHandlers(socket: Socket, realtime: RealtimeManager): void {
    const events: [string, LabelField][] = [
        [ServerEvents.setPlayerRole, 'role'],
        [ServerEvents.setPlayerStatus, 'status'],
    ];
    for (const [event, field] of events) {
        socket.on(event, (payload: unknown, ack?: unknown) =>
            setPlayerLabel(realtime, socket, field, payload, ack),
        );
    }
}
