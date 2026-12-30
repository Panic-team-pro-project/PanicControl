import type { Socket } from 'socket.io';
import { ClientEvents } from 'common/events';
import { reconnectGraceMs } from '../../config.js';
import type { Player } from '../../rooms/player.js';
import type { Room } from '../../rooms/room.js';
import type { RealtimeManager } from '../realtimeManager.js';

function closeRoomLater(realtime: RealtimeManager, room: Room): void {
    const { roomCode } = room;
    room.isConnected = false;
    realtime.io
        .to(roomCode)
        .emit(ClientEvents.consoleDisconnected, { message: 'Console disconnected' });

    room.disconnectTimer = setTimeout(() => {
        if (room.isConnected) {
            return;
        }

        realtime.rooms.removeRoom(roomCode);
        realtime.io.to(roomCode).emit(ClientEvents.roomClosed, {
            message: 'Room closed due to host disconnection',
        });
    }, reconnectGraceMs);
}

function promoteNewHost(realtime: RealtimeManager, room: Room): void {
    const newHost = room.migrateHost();
    if (newHost) {
        realtime.io
            .to(newHost.socketId)
            .emit(ClientEvents.promoteToHost, { message: 'You are now the host' });
    }
}

function removePlayerLater(realtime: RealtimeManager, room: Room, player: Player): void {
    const { socketId } = player;
    player.isConnected = false;
    realtime.io
        .to(room.roomSocketId)
        .emit(ClientEvents.disconnectedUser, { playerId: player.playerId });
    realtime.emitPlayers(room);

    player.disconnectTimer = setTimeout(() => {
        if (player.isConnected) {
            return;
        }

        room.removePlayer(socketId);
        promoteNewHost(realtime, room);
        realtime.emitPlayers(room);
    }, reconnectGraceMs);
}

function handleDisconnect(realtime: RealtimeManager, socket: Socket): void {
    const roomCode: unknown = socket.data.roomCode;
    const room = typeof roomCode === 'string' ? realtime.rooms.getRoom(roomCode) : undefined;
    if (!room) {
        return;
    }

    if (room.roomSocketId === socket.id) {
        closeRoomLater(realtime, room);
        return;
    }

    const player = room.players.find((p) => p.socketId === socket.id);
    if (player) {
        removePlayerLater(realtime, room, player);
    }
}

export function registerDisconnectHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on('disconnect', () => handleDisconnect(realtime, socket));
}
