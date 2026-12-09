import type { Socket } from 'socket.io';
import { ClientEvents, ServerEvents } from 'common/events';
import type { Room } from '../../rooms/room.js';
import type { RealtimeManager } from '../realtimeManager.js';

function createRoom(realtime: RealtimeManager, socket: Socket): void {
    const roomCode = realtime.rooms.generateUniqueRoomCode();
    const room = realtime.rooms.createRoom(roomCode, socket.id);
    room.selectedGameId = realtime.catalogue.list()[0]?.id ?? null;

    socket.join(roomCode);
    socket.data.roomCode = roomCode;

    console.log(`📺 Salon créé : ${roomCode} par l'hôte ${socket.id}`);
    socket.emit(ClientEvents.roomCreated, { roomCode });
    realtime.emitCatalogue(socket, room);
}

function resumeRoom(realtime: RealtimeManager, socket: Socket, room: Room, roomCode: string): void {
    room.roomSocketId = socket.id;
    room.isConnected = true;
    room.resetDisconnectTimer();

    socket.join(roomCode);
    socket.data.roomCode = roomCode;

    console.log(
        `✅ Console reconnectée avec succès sur le salon ${roomCode} (Nouveau socket: ${socket.id})`,
    );

    socket.emit(ClientEvents.reconnectedToRoom, { roomCode });
    socket.emit(ClientEvents.updatePlayers, room.getPlayersInfos());
    realtime.emitCatalogue(socket, room);
    if (room.phase === 'playing' && room.game) {
        socket.emit(ClientEvents.gameStarted, room.game);
    }

    realtime.io
        .to(roomCode)
        .emit(ClientEvents.consoleReconnected, { message: 'Console is back online' });
}

function reconnectToRoom(realtime: RealtimeManager, socket: Socket, roomCode: unknown): void {
    if (typeof roomCode !== 'string') {
        socket.emit(ClientEvents.error, { message: 'Invalid payload' });
        return;
    }

    const room = realtime.rooms.getRoom(roomCode);
    if (!room) {
        console.log(`❌ Salon introuvable pour la reconnexion : ${roomCode}`);
        socket.emit(ClientEvents.error, { message: 'Room not found for reconnection' });
        return;
    }

    if (room.isConnected) {
        console.log(
            `⚠️ Tentative de reconnexion sur le salon ${roomCode}, mais l'hôte est déjà connecté.`,
        );
        socket.emit(ClientEvents.error, { message: 'Room is already connected' });
        return;
    }

    resumeRoom(realtime, socket, room, roomCode);
}

export function registerConsoleHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.createRoom, () => createRoom(realtime, socket));
    socket.on(ServerEvents.reconnectToRoom, (roomCode: unknown) =>
        reconnectToRoom(realtime, socket, roomCode),
    );
}
