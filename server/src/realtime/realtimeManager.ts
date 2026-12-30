import type { Server, Socket } from 'socket.io';
import type { CatalogueSelectionEvent } from 'common/catalogue';
import { ClientEvents } from 'common/events';
import type { GameInfo } from 'common/gameManifest';
import type { AccountsOptions } from '../accounts/accounts.types.js';
import type { Catalogue } from '../games/catalogue.js';
import type { Player } from '../rooms/player.js';
import type { Room } from '../rooms/room.js';
import type { RoomManager } from '../rooms/roomManager.js';
import type { Sender } from './realtime.types.js';

export class RealtimeManager {
    constructor(
        readonly io: Server,
        readonly rooms: RoomManager,
        readonly catalogue: Catalogue,
        readonly accounts: AccountsOptions | undefined = undefined,
    ) {}

    identify(socket: Socket): Sender | undefined {
        const roomCode: unknown = socket.data.roomCode;
        if (typeof roomCode !== 'string') {
            return undefined;
        }

        const room = this.rooms.getRoom(roomCode);
        if (!room) {
            return undefined;
        }

        const isConsole = room.roomSocketId === socket.id;
        const player = room.players.find((p) => p.socketId === socket.id);
        if (!isConsole && !player) {
            return undefined;
        }

        return { room, roomCode, isConsole, player };
    }

    selectedGame(room: Room): GameInfo | null {
        return room.selectedGameId === null
            ? null
            : (this.catalogue.get(room.selectedGameId) ?? null);
    }

    selectionOf(room: Room): CatalogueSelectionEvent {
        return { selectedGame: this.selectedGame(room), focus: room.catalogueFocus };
    }

    emitSelection(room: Room): void {
        this.io.to(room.roomCode).emit(ClientEvents.catalogueSelection, this.selectionOf(room));
    }

    emitPlayers(room: Room): void {
        this.io.to(room.roomSocketId).emit(ClientEvents.updatePlayers, room.getPlayersInfos());
    }

    emitCatalogue(socket: Socket, room: Room): void {
        socket.emit(ClientEvents.catalogue, {
            games: this.catalogue.list(),
            selectedGameId: room.selectedGameId,
        });
    }

    emitPlayerState(player: Player): void {
        this.io
            .to(player.socketId)
            .emit(ClientEvents.playerState, { role: player.role, status: player.status });
    }

    emitPlayerView(socket: Socket, room: Room, player: Player): void {
        if (room.phase !== 'playing' || !room.game) {
            socket.emit(ClientEvents.catalogueSelection, this.selectionOf(room));

            return;
        }
        socket.emit(ClientEvents.gameStarted, room.game);
        socket.emit(ClientEvents.playerState, { role: player.role, status: player.status });
        const layout = room.layoutFor(player);
        if (layout) {
            socket.emit(ClientEvents.controllerLayout, { layout });
        }
    }
}
