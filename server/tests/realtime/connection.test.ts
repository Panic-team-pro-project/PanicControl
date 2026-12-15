// Socket flows: consoles and controllers join, leave and come back.
import { describe, expect, it, vi } from 'vitest';
import { ClientEvents, ServerEvents } from 'common/events';
import { maxPlayersPerRoom } from '../../src/config.js';
import {
    PLAYER_GRACE_TIME,
    CONSOLE_GRACE_TIME,
    newConsole,
    newController,
    watchPlayers,
    connectedSockets,
    collect,
    rawSocket,
    useSocketServer,
} from './socketHarness.js';

vi.mock('../../src/config.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/config.js')>()),
    maxPlayersPerRoom: 8,
}));

useSocketServer();

describe('backend ↔ console', () => {
    it('the console connects to the server, then disconnects', async () => {
        const consoleSdk = newConsole();
        const events: string[] = [];
        consoleSdk.onConnect(() => events.push('connect'));
        consoleSdk.onDisconnect((reason) => events.push(reason));

        await vi.waitFor(() => {
            expect(events).toEqual(['connect']);
            expect(connectedSockets()).toBe(1);
        });

        consoleSdk.disconnect();

        await vi.waitFor(() => {
            expect(events).toEqual(['connect', 'io client disconnect']);
            expect(connectedSockets()).toBe(0);
        });
    });

    it('creates a room and receives its code', async () => {
        const consoleSdk = newConsole();

        const roomCode = await consoleSdk.createRoom();

        // Room code is 6 characters, excluding I, O, 0 and 1 to avoid confusion
        expect(roomCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
        expect(consoleSdk.roomCode).toBe(roomCode);
    });
});

describe('backend ↔ controller', () => {
    it('the controller connects to the server, then disconnects', async () => {
        const controller = newController();
        const events: string[] = [];
        controller.onConnect(() => events.push('connect'));
        controller.onDisconnect((reason) => events.push(reason));

        await vi.waitFor(() => {
            expect(events).toEqual(['connect']);
            expect(connectedSockets()).toBe(1);
        });

        controller.disconnect();

        await vi.waitFor(() => {
            expect(events).toEqual(['connect', 'io client disconnect']);
            expect(connectedSockets()).toBe(0);
        });
    });

    it('joins a room with its code and receives a player ID', async () => {
        const roomCode = await newConsole().createRoom();
        const controller = newController();

        const playerId = await controller.joinRoom(roomCode, 'Mario');

        expect(playerId).toMatch(/^[a-z0-9]+$/);
        expect(controller.roomCode).toBe(roomCode);
        expect(controller.playerId).toBe(playerId);
    });

    it('joining an unknown room is refused with the server message', async () => {
        await expect(newController().joinRoom('NOPE00', 'Mario')).rejects.toThrow('Room not found');
    });

    it('an invalid player name is refused', async () => {
        const roomCode = await newConsole().createRoom();

        await expect(newController().joinRoom(roomCode, '   ')).rejects.toThrow(
            'Invalid player name',
        );
    });

    it('a join with arguments of the wrong type is refused without breaking the server', async () => {
        const roomCode = await newConsole().createRoom();
        const socket = rawSocket();
        const errors: unknown[] = [];
        socket.on(ClientEvents.error, (error: unknown) => errors.push(error));

        socket.emit(ServerEvents.joinRoom, roomCode, 42);
        socket.emit(ServerEvents.joinRoom, { code: roomCode }, 'Mario');
        socket.emit(ServerEvents.joinRoom, roomCode, 'Mario', 7);
        socket.emit(ServerEvents.reconnectToRoom, 123);

        await vi.waitFor(() => {
            expect(errors).toEqual(Array(4).fill({ message: 'Invalid payload' }));
        });
        await expect(newController().joinRoom(roomCode, 'Mario')).resolves.toBeTypeOf('string');
    });

    it('a full room refuses the next player', async () => {
        const roomCode = await newConsole().createRoom();

        // Fill the room up to the limit, all players joining at the same time
        await Promise.all(
            Array.from({ length: maxPlayersPerRoom }, (_, i) =>
                newController().joinRoom(roomCode, `Player${i + 1}`),
            ),
        );

        await expect(newController().joinRoom(roomCode, 'OneTooMany')).rejects.toThrow(
            'Room is full',
        );
    });
});

describe('console ↔ controller', () => {
    it('the console receives the player list, with the first player as host', async () => {
        const consoleSdk = newConsole();
        const updates = watchPlayers(consoleSdk);
        const roomCode = await consoleSdk.createRoom();

        const mario = newController();
        const luigi = newController();
        const marioId = await mario.joinRoom(roomCode, 'Mario');
        const luigiId = await luigi.joinRoom(roomCode, 'Luigi');

        // Each controller is told whether it is the host, too
        expect([mario.isHost, luigi.isHost]).toEqual([true, false]);
        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([
                { name: 'Mario', playerId: marioId, isHost: true, isConnected: true },
                { name: 'Luigi', playerId: luigiId, isHost: false, isConnected: true },
            ]);
        });
    });

    it('the console receives the ID of a player who disconnects', async () => {
        const consoleSdk = newConsole();
        const disconnectedIds: string[] = [];
        consoleSdk.onDisconnectedUser((playerId) => disconnectedIds.push(playerId));
        const roomCode = await consoleSdk.createRoom();
        const controller = newController();
        const playerId = await controller.joinRoom(roomCode, 'Mario');

        controller.disconnect();

        await vi.waitFor(() => {
            expect(disconnectedIds).toEqual([playerId]);
        });
    });

    it('a player who comes back with their player ID keeps their place', async () => {
        const consoleSdk = newConsole();
        const updates = watchPlayers(consoleSdk);
        const roomCode = await consoleSdk.createRoom();
        const firstController = newController();
        const playerId = await firstController.joinRoom(roomCode, 'Mario');

        firstController.disconnect();
        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ name: 'Mario', isConnected: false }]);
        });

        const rejoinedId = await newController().reconnectToRoom(roomCode, 'Mario', playerId);

        expect(rejoinedId).toBe(playerId);
        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ name: 'Mario', isConnected: true }]);
        });
    });

    it('a player who comes back under another name is shown with the new name', async () => {
        const consoleSdk = newConsole();
        const updates = watchPlayers(consoleSdk);
        const roomCode = await consoleSdk.createRoom();
        const firstController = newController();
        const playerId = await firstController.joinRoom(roomCode, 'Mario');

        firstController.disconnect();
        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ name: 'Mario', isConnected: false }]);
        });

        await newController().reconnectToRoom(roomCode, 'Luigi', playerId);

        await vi.waitFor(() => {
            expect(updates.at(-1)).toEqual([
                expect.objectContaining({ playerId, name: 'Luigi', isConnected: true }),
            ]);
        });
    });

    it('a reconnection with a refused name is rejected and keeps the previous name', async () => {
        const consoleSdk = newConsole();
        const updates = watchPlayers(consoleSdk);
        const roomCode = await consoleSdk.createRoom();
        const firstController = newController();
        const playerId = await firstController.joinRoom(roomCode, 'Mario');

        firstController.disconnect();
        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ name: 'Mario', isConnected: false }]);
        });

        await expect(newController().reconnectToRoom(roomCode, '   ', playerId)).rejects.toThrow(
            'Invalid player name',
        );
        await newController().reconnectToRoom(roomCode, 'Mario', playerId);

        await vi.waitFor(() => {
            expect(updates.at(-1)).toEqual([
                expect.objectContaining({ playerId, name: 'Mario', isConnected: true }),
            ]);
        });
        expect(updates.flat().some((player) => player.name !== 'Mario')).toBe(false);
    });

    it('controllers are told when the console leaves and comes back', async () => {
        const firstConsole = newConsole();
        const roomCode = await firstConsole.createRoom();
        const controller = newController();
        const messages: string[] = [];
        controller.onConsoleDisconnected((message) => messages.push(message));
        controller.onConsoleReconnected((message) => messages.push(message));
        await controller.joinRoom(roomCode, 'Mario');

        firstConsole.disconnect();
        await vi.waitFor(() => {
            expect(messages).toEqual(['Console disconnected']);
        });

        const newConsoleSdk = newConsole();
        const updates = watchPlayers(newConsoleSdk);

        await expect(newConsoleSdk.reconnectToRoom(roomCode)).resolves.toBe(roomCode);
        await vi.waitFor(() => {
            expect(messages).toEqual(['Console disconnected', 'Console is back online']);
            expect(updates.at(-1)).toMatchObject([{ name: 'Mario' }]);
        });
    });

    it('a console that leaves twice gets the full wait time the second time', async () => {
        const firstConsole = newConsole();
        const roomCode = await firstConsole.createRoom();
        const controller = newController();
        const messages: string[] = [];
        controller.onConsoleDisconnected((message) => messages.push(message));
        await controller.joinRoom(roomCode, 'Mario');

        vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
        firstConsole.disconnect();
        await vi.waitFor(() => expect(messages).toHaveLength(1));
        vi.advanceTimersByTime(CONSOLE_GRACE_TIME - 10_000);

        const secondConsole = newConsole();
        const recovered = collect(secondConsole.onReconnectedToRoom.bind(secondConsole));
        await expect(secondConsole.reconnectToRoom(roomCode)).resolves.toBe(roomCode);
        expect(recovered).toEqual([[roomCode]]);

        // The timer of the first disconnection would have fired here
        secondConsole.disconnect();
        await vi.waitFor(() => expect(messages).toHaveLength(2));
        vi.advanceTimersByTime(15_000);
        vi.useRealTimers();

        await expect(newConsole().reconnectToRoom(roomCode)).resolves.toBe(roomCode);
    });

    it('when the host leaves for good, the next player becomes host', async () => {
        const consoleSdk = newConsole();
        const updates = watchPlayers(consoleSdk);
        const roomCode = await consoleSdk.createRoom();
        const mario = newController();
        await mario.joinRoom(roomCode, 'Mario');
        const luigi = newController();
        let promoted = false;
        luigi.onPromoteToHost(() => (promoted = true));
        await luigi.joinRoom(roomCode, 'Luigi');

        // Fake clock, which still moves with real time so the sockets keep working,
        // and jumps over the server's 30-second wait for Mario to come back
        vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
        mario.disconnect();
        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ name: 'Mario', isConnected: false }, {}]);
        });
        vi.advanceTimersByTime(PLAYER_GRACE_TIME);
        vi.useRealTimers();

        await vi.waitFor(() => {
            expect(promoted).toBe(true);
            expect(updates.at(-1)).toMatchObject([{ name: 'Luigi', isHost: true }]);
        });
    });
});
