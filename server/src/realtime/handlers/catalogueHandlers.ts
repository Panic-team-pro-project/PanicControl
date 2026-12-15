import type { Socket } from 'socket.io';
import { ClientEvents, ServerEvents } from 'common/events';
import { type Direction, directions } from 'common/controllerLayout';
import { isPlainObject } from 'common/validation';
import { ignore } from '../acks.js';
import type { RealtimeManager } from '../realtimeManager.js';

function isDirection(value: unknown): value is Direction {
    return directions.some((direction) => direction === value);
}

function navigateCatalogue(realtime: RealtimeManager, socket: Socket, payload: unknown): void {
    const sender = realtime.identify(socket);
    if (!sender?.player?.isHost || sender.room.phase !== 'lobby') {
        ignore(ServerEvents.navigateCatalogue, 'not allowed');
        return;
    }

    const direction = isPlainObject(payload) ? payload.direction : undefined;
    if (!isDirection(direction)) {
        ignore(ServerEvents.navigateCatalogue, 'invalid direction');
        return;
    }

    const { room, roomCode } = sender;
    const ids = realtime.catalogue.list().map((game) => game.id);
    if (room.moveSelection(direction, ids)) {
        realtime.io
            .to(roomCode)
            .emit(ClientEvents.catalogueSelection, { selectedGame: realtime.selectedGame(room) });
    }
}

export function registerCatalogueHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.navigateCatalogue, (payload: unknown) =>
        navigateCatalogue(realtime, socket, payload),
    );
}
