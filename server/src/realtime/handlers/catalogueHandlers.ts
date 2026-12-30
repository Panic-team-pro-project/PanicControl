import type { Socket } from 'socket.io';
import {
    parseCatalogueCommandPayload,
    parseConsoleAccountPayload,
    type CatalogueCommandEvent,
} from 'common/catalogue';
import { ClientEvents, ServerEvents } from 'common/events';
import { type Direction, directions } from 'common/controllerLayout';
import { isPlainObject } from 'common/validation';
import type { RealtimeManager } from '../realtimeManager.js';
import type { Sender } from '../realtime.types.js';

function isDirection(value: unknown): value is Direction {
    return directions.some((direction) => direction === value);
}

function hostInLobby(realtime: RealtimeManager, socket: Socket): Sender | null {
    const sender = realtime.identify(socket);

    return sender?.player?.isHost && sender.room.phase === 'lobby' ? sender : null;
}

// Left and right change the game, up and down move the focus inside its card.
function navigateCatalogue(realtime: RealtimeManager, socket: Socket, payload: unknown): void {
    const sender = hostInLobby(realtime, socket);
    const direction = isPlainObject(payload) ? payload.direction : undefined;
    if (!sender || !isDirection(direction)) {
        return;
    }

    const { room } = sender;
    const moved =
        direction === 'left' || direction === 'right'
            ? room.moveSelection(
                  direction,
                  realtime.catalogue.list().map((game) => game.id),
              )
            : room.moveFocus(direction === 'up' ? -1 : 1, realtime.selectedGame(room));
    if (moved) {
        realtime.emitSelection(room);
    }
}

function catalogueCommand(realtime: RealtimeManager, socket: Socket, payload: unknown): void {
    const sender = hostInLobby(realtime, socket);
    const parsed = parseCatalogueCommandPayload(payload);
    const game = sender ? realtime.selectedGame(sender.room) : null;
    if (!sender || !parsed || !game) {
        return;
    }

    const { room } = sender;
    const event: CatalogueCommandEvent = {
        command: parsed.command,
        gameId: game.id,
        focus: room.catalogueFocus,
    };
    realtime.io.to(room.roomSocketId).emit(ClientEvents.catalogueCommand, event);
}

function setConsoleAccount(realtime: RealtimeManager, socket: Socket, payload: unknown): void {
    const sender = realtime.identify(socket);
    const parsed = parseConsoleAccountPayload(payload);
    if (!sender?.isConsole || !parsed) {
        return;
    }

    const { room } = sender;
    if (room.setConsoleSignedIn(parsed.signedIn, realtime.selectedGame(room))) {
        realtime.emitSelection(room);
    }
}

export function registerCatalogueHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.navigateCatalogue, (payload: unknown) =>
        navigateCatalogue(realtime, socket, payload),
    );
    socket.on(ServerEvents.catalogueCommand, (payload: unknown) =>
        catalogueCommand(realtime, socket, payload),
    );
    socket.on(ServerEvents.setConsoleAccount, (payload: unknown) =>
        setConsoleAccount(realtime, socket, payload),
    );
}
