// Socket flows: the controller layout chosen by the game (raw events).
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ClientEvents, ServerEvents } from 'common/events';
import { ControllerSDK } from '../../../sdk/src/index.js';
import { Catalogue } from '../../src/games/catalogue.js';
import type { RawSocket } from './socketHarness.js';
import {
    RICH,
    newController,
    lobby,
    codeOf,
    restartServer,
    rawSocket,
    rawConsole,
    useSocketServer,
} from './socketHarness.js';

vi.mock('../../src/config.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/config.js')>()),
    maxPlayersPerRoom: 8,
}));

useSocketServer();

type Ack = { ok: true } | { ok: false; error: { code: string } };

interface Phone {
    socket: RawSocket;
    playerId: string;
    layouts: unknown[];
}

describe('controller layout', () => {
    const button = { type: 'button', id: 'fire', label: 'Fire' };
    const choice = { type: 'choice', id: 'pick', question: 'Pick', options: ['a', 'b'] };
    const layoutA = { components: [button, choice] };
    const layoutB = { components: [{ type: 'button', id: 'other', label: 'Other' }] };

    beforeEach(async () => {
        await restartServer(new Catalogue([RICH]));
    });

    async function phone(roomCode: string, name: string, playerId?: string): Promise<Phone> {
        const socket = rawSocket();
        const layouts: unknown[] = [];
        socket.on(ClientEvents.controllerLayout, (message) => layouts.push(message));
        const joined = new Promise<{ playerId: string }>((resolve) =>
            socket.once(ClientEvents.playerJoined, resolve),
        );
        socket.emit(
            ServerEvents.joinRoom,
            ...(playerId ? [roomCode, name, playerId] : [roomCode, name]),
        );
        return { socket, playerId: (await joined).playerId, layouts };
    }

    // A raw console and `count` raw phones in a started game, the first phone being the host
    async function playing(count: number) {
        const console_ = await rawConsole();
        const phones: Phone[] = [];
        for (let i = 0; i < count; i++) {
            phones.push(await phone(console_.roomCode, `Player${i + 1}`));
        }
        const started = new Promise((resolve) =>
            phones[0]?.socket.once(ClientEvents.gameStarted, resolve),
        );
        phones[0]?.socket.emit(ServerEvents.startGame);
        await started;
        const actions: { playerId: string; type: string; data: unknown }[] = [];
        console_.socket.on(ClientEvents.playerAction, (action) => actions.push(action));

        return { consoleSocket: console_.socket, roomCode: console_.roomCode, phones, actions };
    }

    async function setLayout(consoleSocket: RawSocket, payload: unknown): Promise<Ack> {
        return (await consoleSocket.emitWithAck(ServerEvents.setControllerLayout, payload)) as Ack;
    }

    function errorCode(ack: Ack): string {
        return ack.ok ? 'OK' : ack.error.code;
    }

    it('a global layout reaches every player, normalized', async () => {
        const { consoleSocket, phones } = await playing(2);

        const ack = await setLayout(consoleSocket, {
            layout: { components: [{ ...button, label: '  Fire  ', extra: 1 }, choice] },
        });

        expect(ack).toEqual({ ok: true });
        await vi.waitFor(() => {
            for (const p of phones) expect(p.layouts).toEqual([{ layout: layoutA }]);
        });
    });

    it('a layout for one player reaches only that player, and a global one replaces it', async () => {
        const { consoleSocket, phones } = await playing(2);
        const [first, second] = phones as [Phone, Phone];

        expect(
            await setLayout(consoleSocket, { layout: layoutA, playerId: second.playerId }),
        ).toEqual({ ok: true });
        await vi.waitFor(() => expect(second.layouts).toEqual([{ layout: layoutA }]));
        expect(first.layouts).toEqual([]);

        await setLayout(consoleSocket, { layout: layoutB });
        await vi.waitFor(() => {
            expect(first.layouts).toEqual([{ layout: layoutB }]);
            expect(second.layouts).toEqual([{ layout: layoutA }, { layout: layoutB }]);
        });
    });

    it('refuses a player, a missing game, a missing room and undeclared components', async () => {
        const lobbyConsole = await rawConsole();
        expect(errorCode(await setLayout(lobbyConsole.socket, { layout: layoutA }))).toBe(
            'NO_GAME_RUNNING',
        );
        const stray = rawSocket();
        expect(errorCode(await setLayout(stray, { layout: layoutA }))).toBe('NOT_IN_ROOM');

        const { consoleSocket, phones } = await playing(1);
        const [host] = phones as [Phone];
        expect(errorCode(await setLayout(host.socket, { layout: layoutA }))).toBe('NOT_CONSOLE');
        expect(
            errorCode(
                await setLayout(consoleSocket, {
                    layout: { components: [{ type: 'joystick', id: 'stick' }] },
                }),
            ),
        ).toBe('COMPONENT_NOT_ALLOWED');
        expect(host.layouts).toEqual([]);
    });

    it('refuses invalid payloads and unknown players', async () => {
        const { consoleSocket, phones } = await playing(1);
        const [host] = phones as [Phone];

        for (const payload of [
            undefined,
            'layout',
            {},
            { layout: { components: [] } },
            { layout: { components: [{ type: 'drawing', id: 'd' }] } },
            { layout: { components: [{ type: 'button', id: 'bad id', label: 'x' }] } },
            { layout: layoutA, playerId: 5 },
            { layout: layoutA, playerId: '' },
        ]) {
            expect(errorCode(await setLayout(consoleSocket, payload))).toBe('INVALID_PAYLOAD');
        }
        expect(
            errorCode(await setLayout(consoleSocket, { layout: layoutA, playerId: 'nobody' })),
        ).toBe('PLAYER_NOT_FOUND');
        expect(host.layouts).toEqual([]);
    });

    it('a player who reconnects gets its layout back', async () => {
        const { consoleSocket, roomCode, phones } = await playing(2);
        const [, second] = phones as [Phone, Phone];
        await setLayout(consoleSocket, { layout: layoutB });
        await setLayout(consoleSocket, { layout: layoutA, playerId: second.playerId });
        const gone = new Promise((resolve) =>
            consoleSocket.once(ClientEvents.disconnectedUser, resolve),
        );
        second.socket.disconnect();
        await gone;

        const back = await phone(roomCode, 'Player2', second.playerId);

        await vi.waitFor(() => expect(back.layouts).toEqual([{ layout: layoutA }]));
    });

    it('a player who joins during the game gets the global layout', async () => {
        const { consoleSocket, roomCode } = await playing(1);
        await setLayout(consoleSocket, { layout: layoutA });

        const late = await phone(roomCode, 'Late');

        await vi.waitFor(() => expect(late.layouts).toEqual([{ layout: layoutA }]));
    });

    it('no layout is sent after the game stops and starts again', async () => {
        const { consoleSocket, roomCode, phones } = await playing(1);
        const [host] = phones as [Phone];
        await setLayout(consoleSocket, { layout: layoutA });
        await vi.waitFor(() => expect(host.layouts).toHaveLength(1));

        const stopped = new Promise((resolve) =>
            host.socket.once(ClientEvents.gameStopped, resolve),
        );
        host.socket.emit(ServerEvents.stopGame);
        await stopped;
        const started = new Promise((resolve) =>
            host.socket.once(ClientEvents.gameStarted, resolve),
        );
        host.socket.emit(ServerEvents.startGame);
        await started;
        const late = await phone(roomCode, 'Late');

        // The server forgot the layout: a standard button action is dropped, a custom one is relayed
        const actions: unknown[] = [];
        consoleSocket.on(ClientEvents.playerAction, (action) => actions.push(action));
        host.socket.emit(ServerEvents.sendAction, { type: 'button', data: { id: 'fire' } });
        host.socket.emit(ServerEvents.sendAction, { type: 'marker' });
        await vi.waitFor(() => expect(actions).toHaveLength(1));
        expect(actions).toEqual([{ playerId: host.playerId, type: 'marker' }]);
        expect(host.layouts).toHaveLength(1);
        expect(late.layouts).toEqual([]);
    });

    describe('with the SDK', () => {
        async function runningGame() {
            const { consoleSdk, roomCode, controllers } = await lobby(2);
            const [host, other] = controllers as [ControllerSDK, ControllerSDK];
            await host.startGame();
            return { consoleSdk, roomCode, host, other };
        }

        it('the console layout reaches the controllers, normalized', async () => {
            const { consoleSdk, host, other } = await runningGame();
            const received: unknown[] = [];
            other.onControllerLayout((layout) => received.push(layout));

            await consoleSdk.setControllerLayout({
                components: [{ ...button, label: '  Fire  ' }, choice] as never,
            });

            await vi.waitFor(() => {
                expect(host.controllerLayout).toEqual(layoutA);
                expect(other.controllerLayout).toEqual(layoutA);
            });
            expect(received).toEqual([layoutA]);
        });

        it('a controller that reconnects gets its layout back', async () => {
            const { consoleSdk, roomCode, other } = await runningGame();
            await consoleSdk.setControllerLayout(layoutA as never);
            await vi.waitFor(() => expect(other.controllerLayout).toEqual(layoutA));
            const playerId = other.playerId as string;
            other.disconnect();

            const back = newController();
            const received: unknown[] = [];
            back.onControllerLayout((layout) => received.push(layout));
            await back.reconnectToRoom(roomCode, 'Player2', playerId);

            await vi.waitFor(() => expect(back.controllerLayout).toEqual(layoutA));
            expect(received).toEqual([layoutA]);
        });

        it('a component outside the manifest is refused', async () => {
            const { consoleSdk, host } = await runningGame();

            const code = await codeOf(
                consoleSdk.setControllerLayout({
                    components: [{ type: 'dpad', id: 'pad' }],
                }),
            );

            expect(code).toBe('COMPONENT_NOT_ALLOWED');
            expect(host.controllerLayout).toBeNull();
        });

        it('the controller layout is cleared when the game stops', async () => {
            const { consoleSdk, host } = await runningGame();
            await consoleSdk.setControllerLayout(layoutA as never);
            await vi.waitFor(() => expect(host.controllerLayout).toEqual(layoutA));

            await host.stopGame();

            await vi.waitFor(() => expect(host.controllerLayout).toBeNull());
        });
    });

    it('relays valid actions and custom ones, and drops the others', async () => {
        const { consoleSocket, phones, actions } = await playing(1);
        const [host] = phones as [Phone];
        await setLayout(consoleSocket, { layout: layoutA });

        host.socket.emit(ServerEvents.sendAction, { type: 'button', data: { id: 'fire' } });
        host.socket.emit(ServerEvents.sendAction, { type: 'button', data: { id: 'ghost' } });
        host.socket.emit(ServerEvents.sendAction, { type: 'button' });
        host.socket.emit(ServerEvents.sendAction, {
            type: 'choice',
            data: { id: 'pick', answer: 'z' },
        });
        host.socket.emit(ServerEvents.sendAction, {
            type: 'choice',
            data: { id: 'pick', answer: 'b' },
        });
        host.socket.emit(ServerEvents.sendAction, { type: 'dpad', data: { id: 'fire' } });
        host.socket.emit(ServerEvents.sendAction, { type: 'jump', data: { height: 3 } });

        await vi.waitFor(() => expect(actions).toHaveLength(3));
        expect(actions).toEqual([
            { playerId: host.playerId, type: 'button', data: { id: 'fire' } },
            { playerId: host.playerId, type: 'choice', data: { id: 'pick', answer: 'b' } },
            { playerId: host.playerId, type: 'jump', data: { height: 3 } },
        ]);
    });

    it('drops standard actions when no layout is set', async () => {
        const { phones, actions } = await playing(1);
        const [host] = phones as [Phone];

        host.socket.emit(ServerEvents.sendAction, { type: 'button', data: { id: 'fire' } });
        host.socket.emit(ServerEvents.sendAction, { type: 'jump' });

        await vi.waitFor(() => expect(actions).toHaveLength(1));
        expect(actions[0]?.type).toBe('jump');
    });
});
