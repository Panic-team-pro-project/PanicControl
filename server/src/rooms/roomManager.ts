import type { Server } from 'socket.io';
import { ClientEvents } from 'common/events';
import { roomInactivityMs } from '../config.js';
import { generateRoomCode } from './ids.js';
import { Room } from './room.js';

// How often inactive rooms are looked for
const cleanupIntervalMs = 60 * 1000;

export class RoomManager {
    private rooms = new Map<string, Room>();
    private cleanupInterval: NodeJS.Timeout;
    private io: Server;

    constructor(io: Server) {
        this.io = io;
        this.cleanupInterval = setInterval(() => {
            this.cleanInactiveRooms(roomInactivityMs);
        }, cleanupIntervalMs);
    }

    private cleanInactiveRooms(inactivityThreshold: number): void {
        const now = Date.now();
        for (const [roomCode, room] of this.rooms.entries()) {
            if (now - room.lastActionTimestamp > inactivityThreshold) {
                console.log(`Room ${roomCode} has been inactive for too long. Removing it.`);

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
