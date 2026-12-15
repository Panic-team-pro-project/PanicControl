import type { Socket } from 'socket.io';
import { ClientEvents } from 'common/events';
import { reconnectGraceMs } from '../../config.js';
import type { Player } from '../../rooms/player.js';
import type { Room } from '../../rooms/room.js';
import type { RealtimeManager } from '../realtimeManager.js';

function closeRoomLater(realtime: RealtimeManager, room: Room, roomCode: string): void {
    room.isConnected = false;
    console.log(
        `⚠️ L'hôte du salon ${roomCode} s'est déconnecté. Le salon est maintenant inactif.`,
    );
    realtime.io
        .to(roomCode)
        .emit(ClientEvents.consoleDisconnected, { message: 'Console disconnected' });

    room.disconnectTimer = setTimeout(() => {
        if (room.isConnected) {
            console.log(`✅ L'hôte du salon ${roomCode} s'est reconnecté à temps.`);
            return;
        }

        realtime.rooms.removeRoom(roomCode);
        console.log(`🚪 Le salon ${roomCode} a été supprimé après la déconnexion de l'hôte.`);
        realtime.io.to(roomCode).emit(ClientEvents.roomClosed, {
            message: 'Room closed due to host disconnection',
        });
    }, reconnectGraceMs);
}

function promoteNewHost(realtime: RealtimeManager, room: Room, roomCode: string): void {
    const newHost = room.migrateHost();
    if (!newHost) {
        return;
    }

    realtime.io.sockets.sockets
        .get(newHost.socketId)
        ?.emit(ClientEvents.promoteToHost, { message: 'You are now the host' });
    console.log(
        `🔄 Le joueur ${newHost.name} (${newHost.socketId}) est maintenant l'hôte du salon ${roomCode}.`,
    );
}

function removePlayerLater(
    realtime: RealtimeManager,
    socket: Socket,
    player: Player,
    room: Room,
    roomCode: string,
): void {
    player.isConnected = false;
    console.log(
        `⏳ Joueur ${player.name} (${socket.id}) est déconnecté. Attente de reconnexion...`,
    );
    realtime.io
        .to(room.roomSocketId)
        .emit(ClientEvents.disconnectedUser, { playerId: player.playerId });
    realtime.emitPlayers(room);

    player.disconnectTimer = setTimeout(() => {
        if (player.isConnected) {
            console.log(`✅ Joueur ${player.name} (${socket.id}) s'est reconnecté à temps.`);
            return;
        }

        room.removePlayer(socket.id);
        console.log(`👋 Joueur ${socket.id} a quitté le salon ${roomCode}`);
        promoteNewHost(realtime, room, roomCode);
        realtime.emitPlayers(room);
    }, reconnectGraceMs);
}

function handleDisconnect(realtime: RealtimeManager, socket: Socket): void {
    console.log(`🔴 Déconnexion : ${socket.id}`);

    const roomCode: unknown = socket.data.roomCode;
    const room = typeof roomCode === 'string' ? realtime.rooms.getRoom(roomCode) : undefined;
    if (!room || typeof roomCode !== 'string') {
        return;
    }

    if (room.roomSocketId === socket.id) {
        closeRoomLater(realtime, room, roomCode);
        return;
    }

    const player = room.players.find((p) => p.socketId === socket.id);
    if (player) {
        removePlayerLater(realtime, socket, player, room, roomCode);
    }
}

export function registerDisconnectHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on('disconnect', () => handleDisconnect(realtime, socket));
}
