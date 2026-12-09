import type { Socket } from 'socket.io';
import { ClientEvents, ErrorCodes, ServerEvents } from 'common/events';
import { checkControllerAction } from 'common/controllerLayout';
import { isPlainObject } from 'common/validation';
import { readGameMessage } from '../../core/messagePayload.js';
import { ignore, replyError, replyOk } from '../acks.js';
import { requireConsoleInGame } from '../guards.js';
import type { RealtimeManager } from '../realtimeManager.js';

function sendAction(realtime: RealtimeManager, socket: Socket, payload: unknown): void {
    const sender = realtime.identify(socket);
    const player = sender?.player;
    if (!sender || !player?.isConnected || sender.room.phase !== 'playing') {
        ignore(ServerEvents.sendAction, 'not allowed');
        return;
    }

    const message = readGameMessage(payload);
    if (!message || !sender.room.isConnected) {
        ignore(ServerEvents.sendAction, 'invalid payload or console offline');
        return;
    }

    const layout = sender.room.layoutFor(player);
    if (checkControllerAction(layout, message.type, message.data) === 'invalid') {
        ignore(ServerEvents.sendAction, 'action does not match the controller layout');
        return;
    }

    realtime.io.to(sender.room.roomSocketId).emit(ClientEvents.playerAction, {
        playerId: player.playerId,
        type: message.type,
        data: message.data,
    });
}

function broadcastMessage(realtime: RealtimeManager, socket: Socket, payload: unknown): void {
    const sender = realtime.identify(socket);
    if (!sender?.isConsole || sender.room.phase !== 'playing') {
        ignore(ServerEvents.broadcastMessage, 'not allowed');
        return;
    }

    const message = readGameMessage(payload);
    if (!message) {
        ignore(ServerEvents.broadcastMessage, 'invalid payload');
        return;
    }

    socket.to(sender.roomCode).emit(ClientEvents.gameMessage, { ...message, isPrivate: false });
}

function sendPrivateMessage(
    realtime: RealtimeManager,
    socket: Socket,
    payload: unknown,
    ack: unknown,
): void {
    const sender = requireConsoleInGame(realtime, socket, ack);
    if (!sender) {
        return;
    }

    const message = readGameMessage(payload);
    const playerId = isPlainObject(payload) ? payload.playerId : undefined;
    if (!message || typeof playerId !== 'string') {
        return replyError(ack, ErrorCodes.invalidPayload, 'Invalid message payload');
    }

    const player = sender.room.findPlayer(playerId);
    if (!player) {
        return replyError(ack, ErrorCodes.playerNotFound);
    }
    if (!player.isConnected) {
        return replyError(ack, ErrorCodes.playerDisconnected);
    }

    realtime.io.to(player.socketId).emit(ClientEvents.gameMessage, { ...message, isPrivate: true });
    replyOk(ack);
}

export function registerMessageHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.sendAction, (payload: unknown) => sendAction(realtime, socket, payload));
    socket.on(ServerEvents.broadcastMessage, (payload: unknown) =>
        broadcastMessage(realtime, socket, payload),
    );
    socket.on(ServerEvents.sendPrivateMessage, (payload: unknown, ack?: unknown) =>
        sendPrivateMessage(realtime, socket, payload, ack),
    );
}
