// Socket flows: malformed requests and data leaks.
import { describe, expect, it, vi } from 'vitest';
import { ClientEvents, ServerEvents } from 'common/events';
import {
    newConsole,
    watchPlayers,
    collect,
    joinRaw,
    rawSocket,
    useSocketServer,
} from './socketHarness.js';

vi.mock('../../src/config.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/config.js')>()),
    maxPlayersPerRoom: 8,
}));

useSocketServer();

describe('malformed requests and leaks', () => {
    // A room with a raw console, a raw host and a raw second player, the game (Duo) being started
    async function rawGame() {
        const consoleSocket = rawSocket();
        const created = new Promise<{ roomCode: string }>((resolve) =>
            consoleSocket.once(ClientEvents.roomCreated, resolve),
        );
        consoleSocket.emit(ServerEvents.createRoom);
        const { roomCode } = await created;
        const host = await joinRaw(roomCode, 'Host');
        const other = await joinRaw(roomCode, 'Other');
        return { consoleSocket, roomCode, host, other };
    }

    const noAckVariants: [string, unknown[]][] = [
        ['no argument', []],
        ['a null payload', [null]],
    ];

    it.each(noAckVariants)(
        'STOP_GAME sent with %s does not stop the server answering',
        async (_name, args) => {
            const { host } = await rawGame();

            host.socket.emit(ServerEvents.stopGame, ...args);
            const refused = await host.socket.emitWithAck(ServerEvents.stopGame, null);
            const started = await host.socket.emitWithAck(ServerEvents.startGame, {});

            expect(refused).toMatchObject({ ok: false, error: { code: 'NO_GAME_RUNNING' } });
            expect(started).toEqual({ ok: true });
        },
    );

    it.each(noAckVariants)(
        'START_GAME sent with %s does not stop the server answering',
        async (_name, args) => {
            const { host } = await rawGame();
            expect(await host.socket.emitWithAck(ServerEvents.startGame, {})).toEqual({
                ok: true,
            });

            host.socket.emit(ServerEvents.startGame, ...args);
            const refused = await host.socket.emitWithAck(ServerEvents.startGame, null);
            const stopped = await host.socket.emitWithAck(ServerEvents.stopGame, {});

            expect(refused).toMatchObject({ ok: false, error: { code: 'GAME_ALREADY_RUNNING' } });
            expect(stopped).toEqual({ ok: true });
        },
    );

    it.each([ServerEvents.setPlayerRole, ServerEvents.sendPrivateMessage])(
        '%s sent with no argument or a null payload does not stop the server answering',
        async (event) => {
            const { consoleSocket, host, other } = await rawGame();
            await host.socket.emitWithAck(ServerEvents.startGame, {});

            consoleSocket.emit(event);
            consoleSocket.emit(event, null);
            const refused = await consoleSocket.emitWithAck(event, null);
            const valid = await consoleSocket.emitWithAck(event, {
                playerId: other.playerId,
                type: 'x',
                role: 'wolf',
            });

            expect(refused).toMatchObject({ ok: false, error: { code: 'INVALID_PAYLOAD' } });
            expect(valid).toEqual({ ok: true });
        },
    );

    it.each([ServerEvents.setPlayerRole, ServerEvents.sendPrivateMessage])(
        '%s with an array or a string payload is refused',
        async (event) => {
            const { consoleSocket, host } = await rawGame();
            await host.socket.emitWithAck(ServerEvents.startGame, {});

            const array = await consoleSocket.emitWithAck(event, [host.playerId, 'x']);
            const string = await consoleSocket.emitWithAck(event, 'nope');

            expect(array).toMatchObject({ ok: false, error: { code: 'INVALID_PAYLOAD' } });
            expect(string).toMatchObject({ ok: false, error: { code: 'INVALID_PAYLOAD' } });
        },
    );

    const consoleOnlyEvents = [
        ServerEvents.sendPrivateMessage,
        ServerEvents.setPlayerRole,
        ServerEvents.setPlayerStatus,
        ServerEvents.setControllerLayout,
        ServerEvents.endGame,
        ServerEvents.unlockAchievement,
    ];

    it.each(consoleOnlyEvents)('%s is reserved to the console during a game', async (event) => {
        const { consoleSocket, host } = await rawGame();
        const outsider = rawSocket();

        expect(await consoleSocket.emitWithAck(event, {})).toMatchObject({
            ok: false,
            error: { code: 'NO_GAME_RUNNING' },
        });
        await host.socket.emitWithAck(ServerEvents.startGame, {});
        expect(await host.socket.emitWithAck(event, {})).toMatchObject({
            ok: false,
            error: { code: 'NOT_CONSOLE' },
        });
        expect(await outsider.emitWithAck(event, {})).toMatchObject({
            ok: false,
            error: { code: 'NOT_IN_ROOM' },
        });
    });

    it('a controller never receives the player list nor the ID of a player who drops', async () => {
        const consoleSdk = newConsole();
        const roomCode = await consoleSdk.createRoom();
        const dropped: string[] = [];
        consoleSdk.onDisconnectedUser((playerId) => dropped.push(playerId));
        const host = await joinRaw(roomCode, 'Host');
        const other = await joinRaw(roomCode, 'Other');
        const leaks: string[] = [];
        host.socket.on(ClientEvents.updatePlayers, () => leaks.push('update_players'));
        host.socket.on(ClientEvents.disconnectedUser, () => leaks.push('disconnected_user'));
        const states = collect<[unknown]>((cb) => {
            host.socket.on(ClientEvents.playerState, cb);
            return () => host.socket.off(ClientEvents.playerState, cb);
        });
        await host.socket.emitWithAck(ServerEvents.startGame, {});

        await consoleSdk.setPlayerRole(other.playerId, 'wolf');
        other.socket.disconnect();
        await vi.waitFor(() => expect(dropped).toEqual([other.playerId]));
        // The console has seen the drop, so the server already sent whatever it sends for it.
        // This message follows on the host's socket: when it arrives, a leak would have too.
        await consoleSdk.setPlayerRole(host.playerId, 'king');

        await vi.waitFor(() => expect(states).toHaveLength(1));
        expect(leaks).toEqual([]);
    });

    it('reconnecting with the ID of a player who is still connected is refused', async () => {
        const consoleSdk = newConsole();
        const roomCode = await consoleSdk.createRoom();
        const updates = watchPlayers(consoleSdk);
        const host = await joinRaw(roomCode, 'Host');
        const victim = await joinRaw(roomCode, 'Victim');
        await host.socket.emitWithAck(ServerEvents.startGame, {});
        const states = collect<[unknown]>((cb) => {
            victim.socket.on(ClientEvents.playerState, cb);
            return () => victim.socket.off(ClientEvents.playerState, cb);
        });
        const intruder = rawSocket();
        const errors: unknown[] = [];
        const intruderEvents: string[] = [];
        intruder.on(ClientEvents.error, (error) => errors.push(error));
        intruder.onAny((event: string) => intruderEvents.push(event));

        intruder.emit(ServerEvents.joinRoom, roomCode, 'Intruder', victim.playerId);
        await vi.waitFor(() =>
            expect(errors).toEqual([{ message: 'This player is already connected.' }]),
        );
        await consoleSdk.setPlayerRole(victim.playerId, 'wolf');
        // The intruder is not in the room: this answer arrives after anything sent to it before
        const answer = await intruder.emitWithAck(ServerEvents.startGame, {});

        expect(answer).toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } });
        expect(intruderEvents).toEqual([ClientEvents.error]);
        await vi.waitFor(() => expect(states).toEqual([[{ role: 'wolf', status: null }]]));
        expect(updates.at(-1)).toMatchObject([
            { name: 'Host', isConnected: true },
            { name: 'Victim', playerId: victim.playerId, isConnected: true, role: 'wolf' },
        ]);
    });
});
