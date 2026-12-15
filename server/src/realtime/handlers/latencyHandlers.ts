import type { Socket } from 'socket.io';
import { ClientEvents, ErrorCodes, ServerEvents } from 'common/events';
import { isPlainObject } from 'common/validation';
import { createRateLimiter } from '../../core/rateLimiter.js';
import { replyError, replyOk } from '../acks.js';
import { requireConsole } from '../guards.js';
import type { RealtimeManager } from '../realtimeManager.js';

export const latencyPingsPerSecond = 20;

function readPingId(payload: unknown): number | undefined {
    const pingId = isPlainObject(payload) ? payload.pingId : undefined;

    return typeof pingId === 'number' && Number.isSafeInteger(pingId) && pingId >= 0
        ? pingId
        : undefined;
}

function pingPlayer(
    realtime: RealtimeManager,
    socket: Socket,
    payload: unknown,
    ack: unknown,
): void {
    const sender = requireConsole(realtime, socket, ack);
    if (!sender) {
        return;
    }

    const pingId = readPingId(payload);
    const playerId = isPlainObject(payload) ? payload.playerId : undefined;
    if (pingId === undefined || typeof playerId !== 'string') {
        return replyError(ack, ErrorCodes.invalidPayload, 'Invalid ping payload');
    }

    const player = sender.room.findPlayer(playerId);
    if (!player) {
        return replyError(ack, ErrorCodes.playerNotFound);
    }
    if (!player.isConnected) {
        return replyError(ack, ErrorCodes.playerDisconnected);
    }

    realtime.io.to(player.socketId).emit(ClientEvents.latencyPing, { pingId });
    replyOk(ack);
}

function answerPing(realtime: RealtimeManager, socket: Socket, payload: unknown): void {
    const sender = realtime.identify(socket);
    const pingId = readPingId(payload);
    if (!sender || sender.isConsole || !sender.player?.isConnected || pingId === undefined) {
        return;
    }

    realtime.io.to(sender.room.roomSocketId).emit(ClientEvents.latencyPong, {
        playerId: sender.player.playerId,
        pingId,
    });
}

export function registerLatencyHandlers(socket: Socket, realtime: RealtimeManager): void {
    const limiter = createRateLimiter(latencyPingsPerSecond);
    const allowed = (): boolean => limiter.consumeToken();

    socket.on(ServerEvents.pingServer, (_payload: unknown, ack?: unknown) => {
        if (allowed()) {
            replyOk(ack);
        }
    });
    socket.on(ServerEvents.pingPlayer, (payload: unknown, ack?: unknown) => {
        if (allowed()) {
            pingPlayer(realtime, socket, payload, ack);
        }
    });
    socket.on(ServerEvents.answerPing, (payload: unknown) => {
        if (allowed()) {
            answerPing(realtime, socket, payload);
        }
    });
}
