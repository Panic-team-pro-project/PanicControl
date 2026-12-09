import type { Socket } from 'socket.io';
import { ClientEvents, ErrorCodes, ServerEvents } from 'common/events';
import { type ControllerLayout, parseControllerLayout } from 'common/controllerLayout';
import { isPlainObject } from 'common/validation';
import type { Room } from '../../rooms/room.js';
import { replyError, replyOk } from '../acks.js';
import { requireConsoleInGame } from '../guards.js';
import type { RealtimeManager } from '../realtimeManager.js';

interface LayoutRequest {
    layout: ControllerLayout;
    playerId: string | undefined;
}

function readLayoutRequest(payload: unknown): LayoutRequest | undefined {
    if (!isPlainObject(payload)) {
        return undefined;
    }

    const layout = parseControllerLayout(payload.layout);
    const { playerId } = payload;
    if (!layout || (playerId !== undefined && (typeof playerId !== 'string' || playerId === ''))) {
        return undefined;
    }

    return { layout, playerId };
}

function usesOnlyDeclaredComponents(room: Room, layout: ControllerLayout): boolean {
    const allowed: readonly string[] = room.game?.controllerComponents ?? [];

    return layout.components.every((component) => allowed.includes(component.type));
}

function setLayoutForAll(realtime: RealtimeManager, room: Room, layout: ControllerLayout): void {
    room.setGlobalControllerLayout(layout);
    for (const player of room.players) {
        if (player.isConnected) {
            realtime.io.to(player.socketId).emit(ClientEvents.controllerLayout, { layout });
        }
    }
}

function setControllerLayout(
    realtime: RealtimeManager,
    socket: Socket,
    payload: unknown,
    ack: unknown,
): void {
    const sender = requireConsoleInGame(realtime, socket, ack);
    if (!sender) {
        return;
    }

    const { room } = sender;
    const request = readLayoutRequest(payload);
    if (!request) {
        return replyError(ack, ErrorCodes.invalidPayload, 'Invalid controller layout');
    }

    const { layout, playerId } = request;
    if (!usesOnlyDeclaredComponents(room, layout)) {
        return replyError(ack, ErrorCodes.componentNotAllowed);
    }

    if (playerId === undefined) {
        setLayoutForAll(realtime, room, layout);
        return replyOk(ack);
    }

    const target = room.findPlayer(playerId);
    if (!target) {
        return replyError(ack, ErrorCodes.playerNotFound);
    }

    target.controllerLayout = layout;
    if (target.isConnected) {
        realtime.io.to(target.socketId).emit(ClientEvents.controllerLayout, { layout });
    }

    replyOk(ack);
}

export function registerControllerLayoutHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.setControllerLayout, (payload: unknown, ack?: unknown) =>
        setControllerLayout(realtime, socket, payload, ack),
    );
}
