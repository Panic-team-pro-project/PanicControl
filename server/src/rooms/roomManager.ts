import type { Server } from 'socket.io';
import { ClientEvents } from 'common/events';
import { roomCleanupIntervalMs, roomInactivityMs } from '../config.js';
import { generateRoomCode } from './ids.js';
import { Room } from './room.js';

export class RoomManager {
    private readonly rooms = new Map<string, Room>();

    constructor(private readonly io: Server) {
        setInterval(() => this.cleanInactiveRooms(), roomCleanupIntervalMs);
    }

    private cleanInactiveRooms(): void {
        const now = Date.now();
        for (const [roomCode, room] of this.rooms) {
            if (now - room.lastActionTimestamp > roomInactivityMs) {
                this.rooms.delete(roomCode);
                this.io.to(roomCode).emit(ClientEvents.roomClosed, {
                    message: 'Room has been closed due to inactivity.',
                });
            }
        }
    }

    // A code that no open room uses, so a new room can never take over an existing one
    generateUniqueRoomCode(): string {
        let roomCode = generateRoomCode();
        while (this.rooms.has(roomCode)) {
            roomCode = generateRoomCode();
        }

        return roomCode;
    }

    createRoom(roomCode: string, hostSocketId: string): Room {
        const room = new Room(roomCode, hostSocketId);
        this.rooms.set(roomCode, room);

        return room;
    }

    getRoom(roomCode: string): Room | undefined {
        const room = this.rooms.get(roomCode);
        if (room) {
            room.updateLastActionTimestamp();
        }

        return room;
    }

    removeRoom(roomCode: string): void {
        this.rooms.delete(roomCode);
    }
}
