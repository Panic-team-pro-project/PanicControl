// Socket flows: player actions and console messages.
import { describe, expect, it, vi } from 'vitest';
import { ClientEvents, ServerEvents } from 'common/events';
import { ControllerSDK } from '../../../sdk/src/index.js';
import type { MessageMeta } from '../../../sdk/src/index.js';
import {
    newController,
    collect,
    lobby,
    selectParty,
    codeOf,
    joinRaw,
    rawSocket,
    useSocketServer,
} from './socketHarness.js';

vi.mock('../../src/config.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/config.js')>()),
    maxPlayersPerRoom: 8,
}));

useSocketServer();

describe('actions and messages', () => {
    it('an action reaches the console with the ID of the player who sent it', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const moves = collect<[string, unknown]>((cb) => consoleSdk.onAction('move', cb));
        const jumps = collect<[string, unknown]>((cb) => consoleSdk.onAction('jump', cb));
        await host.startGame();

        other.sendAction('move', { x: 3 });
        host.sendAction('jump');

        await vi.waitFor(() => {
            expect(moves).toEqual([[other.playerId, { x: 3 }]]);
            expect(jumps).toHaveLength(1);
            expect(jumps[0]?.[0]).toBe(host.playerId);
        });
    });

    it('a player ID forged in the payload is ignored', async () => {
        const { consoleSdk, roomCode, controllers } = await lobby(1);
        const host = controllers[0] as ControllerSDK;
        await selectParty(host);
        const { socket, playerId } = await joinRaw(roomCode, 'Luigi');
        const actions = collect<[string, unknown]>((cb) => consoleSdk.onAction('hack', cb));
        await host.startGame();

        socket.emit(ServerEvents.sendAction, { type: 'hack', playerId: host.playerId });

        await vi.waitFor(() => expect(actions).toEqual([[playerId, undefined]]));
    });

    it('an action with an invalid payload is not relayed', async () => {
        const { consoleSdk, roomCode, controllers } = await lobby(1);
        const host = controllers[0] as ControllerSDK;
        await selectParty(host);
        const { socket } = await joinRaw(roomCode, 'Luigi');
        const received = collect<[string, unknown]>((cb) => consoleSdk.onAction('ok', cb));
        const strays: unknown[] = [];
        consoleSdk.onAction('bad type!', (...args) => strays.push(args));
        consoleSdk.onAction('', (...args) => strays.push(args));
        await host.startGame();

        socket.emit(ServerEvents.sendAction, { type: 'bad type!' });
        socket.emit(ServerEvents.sendAction, { type: '' });
        socket.emit(ServerEvents.sendAction, { type: 'x'.repeat(65) });
        socket.emit(ServerEvents.sendAction, { type: 'ok', data: 'a'.repeat(70_000) });
        socket.emit(ServerEvents.sendAction, 'nope');
        socket.emit(ServerEvents.sendAction, { type: 'ok', data: 1 });

        await vi.waitFor(() => expect(received).toHaveLength(1));
        expect(received[0]?.[1]).toBe(1);
        expect(strays).toEqual([]);
    });

    it('an action sent in the lobby is not relayed', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const host = controllers[0] as ControllerSDK;
        const received = collect<[string, unknown]>((cb) => consoleSdk.onAction('tap', cb));

        host.sendAction('tap', 'lobby');
        await host.startGame();
        host.sendAction('tap', 'game');

        await vi.waitFor(() => expect(received).toHaveLength(1));
        expect(received[0]?.[1]).toBe('game');
    });

    it('a broadcast reaches every controller', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const onHost = collect<[unknown, MessageMeta]>((cb) => host.onMessage('score', cb));
        const onOther = collect<[unknown, MessageMeta]>((cb) => other.onMessage('score', cb));
        await host.startGame();

        consoleSdk.broadcast('score', { value: 10 });

        await vi.waitFor(() => {
            expect(onHost).toEqual([[{ value: 10 }, { isPrivate: false }]]);
            expect(onOther).toEqual([[{ value: 10 }, { isPrivate: false }]]);
        });
    });

    it('the console that broadcasts does not receive its own message', async () => {
        const consoleSocket = rawSocket();
        const roomCreated = new Promise<{ roomCode: string }>((resolve) =>
            consoleSocket.once(ClientEvents.roomCreated, resolve),
        );
        consoleSocket.emit(ServerEvents.createRoom);
        const { roomCode } = await roomCreated;
        const host = newController();
        await host.joinRoom(roomCode, 'Mario');
        await selectParty(host);
        const echoes: unknown[] = [];
        consoleSocket.on(ClientEvents.gameMessage, (message) => echoes.push(message));
        const received = collect<[unknown, MessageMeta]>((cb) => host.onMessage('news', cb));
        await host.startGame();

        consoleSocket.emit(ServerEvents.broadcastMessage, { type: 'news', data: 1 });

        await vi.waitFor(() => expect(received).toHaveLength(1));
        expect(echoes).toEqual([]);
    });

    it('a broadcast sent in the lobby is not received', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const host = controllers[0] as ControllerSDK;
        const received = collect<[unknown, MessageMeta]>((cb) => host.onMessage('news', cb));

        consoleSdk.broadcast('news', 'lobby');
        await host.startGame();
        consoleSdk.broadcast('news', 'game');

        await vi.waitFor(() => expect(received).toHaveLength(1));
        expect(received[0]?.[0]).toBe('game');
    });

    it('a private message reaches only its target', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const onHost = collect<[unknown, MessageMeta]>((cb) => host.onMessage('secret', cb));
        const onOther = collect<[unknown, MessageMeta]>((cb) => other.onMessage('secret', cb));
        await host.startGame();

        await consoleSdk.sendToPlayer(other.playerId as string, 'secret', 'psst');
        // Same console socket, same order: the broadcast arrives after the private message
        consoleSdk.broadcast('secret', 'everyone');

        await vi.waitFor(() => {
            expect(onOther).toEqual([
                ['psst', { isPrivate: true }],
                ['everyone', { isPrivate: false }],
            ]);
            expect(onHost).toEqual([['everyone', { isPrivate: false }]]);
        });
    });

    it('a private message to an unknown player is refused', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        await (controllers[0] as ControllerSDK).startGame();

        expect(await codeOf(consoleSdk.sendToPlayer('nobody', 'secret', 'psst'))).toBe(
            'PLAYER_NOT_FOUND',
        );
    });

    it('a private message to a player who is away is refused', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const gone = collect<[string]>((cb) => consoleSdk.onDisconnectedUser(cb));
        await host.startGame();
        other.disconnect();
        await vi.waitFor(() => expect(gone).toHaveLength(1));

        expect(await codeOf(consoleSdk.sendToPlayer(other.playerId as string, 'secret', 'x'))).toBe(
            'PLAYER_DISCONNECTED',
        );
    });

    it('a private message in the lobby is refused', async () => {
        const { consoleSdk, controllers } = await lobby(1);

        expect(
            await codeOf(
                consoleSdk.sendToPlayer((controllers[0] as ControllerSDK).playerId as string, 'a'),
            ),
        ).toBe('NO_GAME_RUNNING');
    });

    it('a private message with an invalid type is refused', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const host = controllers[0] as ControllerSDK;
        await host.startGame();

        expect(await codeOf(consoleSdk.sendToPlayer(host.playerId as string, 'bad type!'))).toBe(
            'INVALID_PAYLOAD',
        );
    });

    it('a controller cannot send a private message or set a role', async () => {
        const { roomCode, controllers } = await lobby(1);
        const host = controllers[0] as ControllerSDK;
        await selectParty(host);
        const { socket, playerId } = await joinRaw(roomCode, 'Luigi');
        await host.startGame();

        const privateMessage = await socket.emitWithAck(ServerEvents.sendPrivateMessage, {
            playerId,
            type: 'x',
        });
        const role = await socket.emitWithAck(ServerEvents.setPlayerRole, {
            playerId,
            role: 'king',
        });

        expect(privateMessage).toMatchObject({ ok: false, error: { code: 'NOT_CONSOLE' } });
        expect(role).toMatchObject({ ok: false, error: { code: 'NOT_CONSOLE' } });
    });
});
