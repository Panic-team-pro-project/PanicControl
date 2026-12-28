import type { Socket } from 'socket.io';
import {
    parseCatalogueCommandPayload,
    parseConsoleAccountPayload,
    type CatalogueCommandEvent,
} from 'common/catalogue';
import { ClientEvents, ServerEvents } from 'common/events';
import { type Direction, directions } from 'common/controllerLayout';
import { isPlainObject } from 'common/validation';
import { ignore } from '../acks.js';
import type { RealtimeManager } from '../realtimeManager.js';
import type { Sender } from '../realtime.types.js';

function isDirection(value: unknown): value is Direction {
    return directions.some((direction) => direction === value);
}

function hostInLobby(realtime: RealtimeManager, socket: Socket, event: string): Sender | null {
    const sender = realtime.identify(socket);
    if (!sender?.player?.isHost || sender.room.phase !== 'lobby') {
        ignore(event, 'not allowed');
        return null;
    }

    return sender;
}

// Left and right change the game, up and down move the focus inside its card.
function navigateCatalogue(realtime: RealtimeManager, socket: Socket, payload: unknown): void {
    const sender = hostInLobby(realtime, socket, ServerEvents.navigateCatalogue);
    if (!sender) {
        return;
    }

    const direction = isPlainObject(payload) ? payload.direction : undefined;
    if (!isDirection(direction)) {
        ignore(ServerEvents.navigateCatalogue, 'invalid direction');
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
    const sender = hostInLobby(realtime, socket, ServerEvents.catalogueCommand);
    if (!sender) {
        return;
    }

    const parsed = parseCatalogueCommandPayload(payload);
    const { room } = sender;
    const game = realtime.selectedGame(room);
    if (!parsed || !game) {
        ignore(ServerEvents.catalogueCommand, 'invalid command');
        return;
    }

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
        ignore(ServerEvents.setConsoleAccount, 'not allowed');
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
