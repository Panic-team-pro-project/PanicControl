// Socket flows: latency measures (developer mode).
import { describe, expect, it, vi } from 'vitest';
import { ClientEvents, ServerEvents } from 'common/events';
import type { RawSocket } from './socketHarness.js';
import {
    newConsole,
    collect,
    lobby,
    codeOf,
    joinRaw,
    rawSocket,
    rawConsole,
    useSocketServer,
} from './socketHarness.js';

vi.mock('../../src/config.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/config.js')>()),
    maxPlayersPerRoom: 8,
}));

useSocketServer();

describe('latency', () => {
    function pongsOf(socket: RawSocket): unknown[] {
        const pongs: unknown[] = [];
        socket.on(ClientEvents.latencyPong, (data: unknown) => pongs.push(data));
        return pongs;
    }

    it('measures the round trip to several players one after the other, with no game running', async () => {
        const { consoleSdk, controllers } = await lobby(2);

        for (const controller of controllers) {
            const latency = await consoleSdk.measureLatency(controller.playerId ?? '');
            expect(Number.isFinite(latency)).toBe(true);
            expect(latency).toBeGreaterThanOrEqual(0);
        }
    });

    it('measures the round trip to the server, for a console and a controller socket', async () => {
        const consoleSdk = newConsole();
        await expect(consoleSdk.measureServerLatency()).resolves.toBeGreaterThanOrEqual(0);

        const socket = rawSocket();
        await expect(socket.emitWithAck(ServerEvents.pingServer, {})).resolves.toEqual({
            ok: true,
        });
    });

    it('answers PING_PLAYER with an error when it is not allowed or not valid', async () => {
        const { socket: consoleSocket, roomCode } = await rawConsole();
        const player = await joinRaw(roomCode, 'Mario');
        const lonely = rawSocket();
        const valid = { playerId: player.playerId, pingId: 1 };

        const ping = (socket: RawSocket, payload: unknown) =>
            socket.emitWithAck(ServerEvents.pingPlayer, payload);

        await expect(ping(lonely, valid)).resolves.toMatchObject({
            ok: false,
            error: { code: 'NOT_IN_ROOM' },
        });
        await expect(ping(player.socket, valid)).resolves.toMatchObject({
            ok: false,
            error: { code: 'NOT_CONSOLE' },
        });
        const invalid: unknown[] = [
            { playerId: player.playerId, pingId: 1.5 },
            { playerId: player.playerId, pingId: -1 },
            { playerId: player.playerId, pingId: '3' },
            { playerId: 42, pingId: 1 },
            null,
            'ping',
        ];
        for (const payload of invalid) {
            await expect(ping(consoleSocket, payload)).resolves.toMatchObject({
                ok: false,
                error: { code: 'INVALID_PAYLOAD' },
            });
        }
        await expect(ping(consoleSocket, { playerId: 'nobody', pingId: 1 })).resolves.toMatchObject(
            { ok: false, error: { code: 'PLAYER_NOT_FOUND' } },
        );
        await expect(ping(consoleSocket, valid)).resolves.toEqual({ ok: true });
    });

    it('does not ping a player of another room', async () => {
        const roomA = await rawConsole();
        const roomB = await rawConsole();
        const playerA = await joinRaw(roomA.roomCode, 'Mario');
        const playerB = await joinRaw(roomB.roomCode, 'Luigi');
        const pingsB: unknown[] = [];
        playerB.socket.on(ClientEvents.latencyPing, (data: unknown) => pingsB.push(data));
        const pingsA: unknown[] = [];
        playerA.socket.on(ClientEvents.latencyPing, (data: unknown) => pingsA.push(data));

        await expect(
            roomA.socket.emitWithAck(ServerEvents.pingPlayer, {
                playerId: playerB.playerId,
                pingId: 1,
            }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'PLAYER_NOT_FOUND' } });
        // A following valid ping to room A's own player shows the events are processed in order
        await expect(
            roomA.socket.emitWithAck(ServerEvents.pingPlayer, {
                playerId: playerA.playerId,
                pingId: 2,
            }),
        ).resolves.toEqual({ ok: true });
        await vi.waitFor(() => expect(pingsA).toHaveLength(1));

        expect(pingsB).toEqual([]);
    });

    it('rejects measureLatency with PLAYER_NOT_FOUND for an unknown player', async () => {
        const { consoleSdk } = await lobby(1);

        await expect(codeOf(consoleSdk.measureLatency('nobody'))).resolves.toBe('PLAYER_NOT_FOUND');
    });

    it('rejects measureLatency with PLAYER_DISCONNECTED for a player who left', async () => {
        const { consoleSdk, controllers } = await lobby(1);
        const gone = collect<[string]>((cb) => consoleSdk.onDisconnectedUser(cb));
        controllers[0]?.disconnect();
        await vi.waitFor(() => expect(gone).toHaveLength(1));

        await expect(
            codeOf(consoleSdk.measureLatency(controllers[0]?.playerId ?? '')),
        ).resolves.toBe('PLAYER_DISCONNECTED');
    });

    it('rejects measureLatency with TIMEOUT when the phone never answers', async () => {
        const consoleSdk = newConsole();
        const roomCode = await consoleSdk.createRoom();
        const silent = await joinRaw(roomCode, 'Silent');

        await expect(codeOf(consoleSdk.measureLatency(silent.playerId, 100))).resolves.toBe(
            'TIMEOUT',
        );
    });

    it('relays a controller answer to its own console only, with the server-side player id', async () => {
        const roomA = await rawConsole();
        const roomB = await rawConsole();
        const playerA = await joinRaw(roomA.roomCode, 'Mario');
        await joinRaw(roomB.roomCode, 'Luigi');
        const pongsA = pongsOf(roomA.socket);
        const pongsB = pongsOf(roomB.socket);

        playerA.socket.emit(ServerEvents.answerPing, { pingId: 5, playerId: 'forged' });
        await vi.waitFor(() => expect(pongsA).toHaveLength(1));
        await new Promise((resolve) => setTimeout(resolve, 100));

        expect(pongsA).toEqual([{ playerId: playerA.playerId, pingId: 5 }]);
        expect(pongsB).toEqual([]);
    });

    it('does not relay an answer from a console, from nobody, or with an invalid pingId', async () => {
        const { socket: consoleSocket, roomCode } = await rawConsole();
        const player = await joinRaw(roomCode, 'Mario');
        const lonely = rawSocket();
        const pongs = pongsOf(consoleSocket);

        consoleSocket.emit(ServerEvents.answerPing, { pingId: 1 });
        lonely.emit(ServerEvents.answerPing, { pingId: 2 });
        for (const pingId of [1.5, -1, '3', null]) {
            player.socket.emit(ServerEvents.answerPing, { pingId });
        }
        player.socket.emit(ServerEvents.answerPing, null);
        player.socket.emit(ServerEvents.answerPing, { pingId: 9 });

        await vi.waitFor(() => expect(pongs).toHaveLength(1));
        expect(pongs).toEqual([{ playerId: player.playerId, pingId: 9 }]);
    });

    it('drops pings beyond 20 a second, without answer', async () => {
        const { socket: consoleSocket, roomCode } = await rawConsole();
        const player = await joinRaw(roomCode, 'Mario');
        let relayed = 0;
        player.socket.on(ClientEvents.latencyPing, () => relayed++);
        let acks = 0;
        // Frozen clock: the bucket cannot refill during the burst
        const spy = vi.spyOn(Date, 'now').mockReturnValue(Date.now());

        try {
            for (let pingId = 0; pingId < 25; pingId++) {
                consoleSocket.emit(
                    ServerEvents.pingPlayer,
                    { playerId: player.playerId, pingId },
                    () => acks++,
                );
            }

            await vi.waitFor(() => expect(relayed).toBe(20));
            await new Promise((resolve) => setTimeout(resolve, 200));
            expect(relayed).toBe(20);
            expect(acks).toBe(20);
        } finally {
            spy.mockRestore();
        }
    });

    it('logs nothing during a successful round', async () => {
        const { consoleSdk, controllers } = await lobby(1);
        vi.mocked(console.log).mockClear();
        vi.mocked(console.warn).mockClear();

        await consoleSdk.measureLatency(controllers[0]?.playerId ?? '');
        await consoleSdk.measureServerLatency();

        expect(console.log).not.toHaveBeenCalled();
        expect(console.warn).not.toHaveBeenCalled();
    });
});
