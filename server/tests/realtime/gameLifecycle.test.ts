// Socket flows: starting and stopping a game, with or without a reason.
import { describe, expect, it, vi } from 'vitest';
import { ClientEvents, ServerEvents } from 'common/events';
import { ControllerSDK } from '../../../sdk/src/index.js';
import { Catalogue } from '../../src/games/catalogue.js';
import type { GameInfo, GameManifest } from 'common/gameManifest';
import type { RawSocket } from './socketHarness.js';
import {
    PLAYER_GRACE_TIME,
    DUO,
    PARTY,
    newController,
    watchPlayers,
    collect,
    lobby,
    selectParty,
    codeOf,
    joinRaw,
    serverUrl,
    restartServer,
    rawSocket,
    useSocketServer,
} from './socketHarness.js';

vi.mock('../../src/config.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/config.js')>()),
    maxPlayersPerRoom: 8,
}));

useSocketServer();

describe('starting and stopping a game', () => {
    it('the host starts the game, the console and all controllers receive it', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const onConsole = collect<[GameManifest]>((cb) => consoleSdk.onGameStarted(cb));
        const onHost = collect<[GameManifest]>((cb) => host.onGameStarted(cb));
        const onOther = collect<[GameManifest]>((cb) => other.onGameStarted(cb));

        await host.startGame();

        await vi.waitFor(() => {
            const duo = { ...DUO, screenUrl: `${serverUrl()}${DUO.screenUrl}` };
            expect(onConsole).toEqual([[duo]]);
            expect(onHost).toEqual([[duo]]);
            expect(onOther).toEqual([[duo]]);
            expect(consoleSdk.game).toEqual(duo);
            expect(host.game).toEqual(duo);
            expect(other.game).toEqual(duo);
        });
    });

    it('the started game and the catalogue carry the URL of the screen page', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host] = controllers as [ControllerSDK, ControllerSDK];
        const started = collect<[GameInfo]>((cb) => consoleSdk.onGameStarted(cb));
        await vi.waitFor(() => expect(consoleSdk.catalogue?.games).toHaveLength(3));

        await host.startGame();

        await vi.waitFor(() => expect(started).toHaveLength(1));
        expect(started[0]?.[0].screenUrl).toBe(`${serverUrl()}/games/duo/screen.html`);
        for (const game of consoleSdk.catalogue?.games ?? []) {
            expect(game.screenUrl).toBe(`${serverUrl()}/games/${game.id}/screen.html`);
        }
    });

    it('a player who is not the host cannot start the game', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const other = controllers[1] as ControllerSDK;

        expect(await codeOf(other.startGame())).toBe('NOT_HOST');
        expect(consoleSdk.game).toBeNull();
        expect(other.game).toBeNull();
    });

    it('a game that needs more players refuses to start', async () => {
        const { consoleSdk, controllers } = await lobby(1);

        expect(await codeOf((controllers[0] as ControllerSDK).startGame())).toBe(
            'NOT_ENOUGH_PLAYERS',
        );
        expect(consoleSdk.game).toBeNull();
    });

    it('a game that accepts fewer players refuses to start', async () => {
        const { controllers } = await lobby(3);

        expect(await codeOf((controllers[0] as ControllerSDK).startGame())).toBe(
            'TOO_MANY_PLAYERS',
        );
    });

    it('starting without any game in the catalogue is refused', async () => {
        await restartServer(new Catalogue([]));
        const { consoleSdk, controllers } = await lobby(1);

        expect(consoleSdk.catalogue?.games ?? []).toEqual([]);
        expect(await codeOf((controllers[0] as ControllerSDK).startGame())).toBe(
            'NO_GAME_SELECTED',
        );
    });

    it('starting a game while one is running is refused', async () => {
        const { controllers } = await lobby(2);
        const host = controllers[0] as ControllerSDK;
        await host.startGame();

        expect(await codeOf(host.startGame())).toBe('GAME_ALREADY_RUNNING');
    });

    it('the host stops the game, the console and all controllers go back to the lobby', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        await host.startGame();
        const onConsole = collect<[]>((cb) => consoleSdk.onGameStopped(cb));
        const onOther = collect<[]>((cb) => other.onGameStopped(cb));

        await host.stopGame();

        await vi.waitFor(() => {
            expect(onConsole).toHaveLength(1);
            expect(onOther).toHaveLength(1);
            expect(consoleSdk.game).toBeNull();
            expect(host.game).toBeNull();
            expect(other.game).toBeNull();
        });
    });

    it('a player who is not the host cannot stop the game', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        await host.startGame();

        expect(await codeOf(other.stopGame())).toBe('NOT_HOST');
        expect(await codeOf(host.stopGame())).toBe('RESOLVED');
        await vi.waitFor(() => expect(consoleSdk.game).toBeNull());
    });

    it('stopping in the lobby is refused', async () => {
        const { controllers } = await lobby(2);

        expect(await codeOf((controllers[0] as ControllerSDK).stopGame())).toBe('NO_GAME_RUNNING');
    });

    it('a player who joins during a game receives it', async () => {
        const { roomCode, controllers } = await lobby(1);
        const host = controllers[0] as ControllerSDK;
        await selectParty(host);
        await host.startGame();
        const late = newController();
        const received = collect<[GameManifest]>((cb) => late.onGameStarted(cb));

        await late.joinRoom(roomCode, 'Luigi');

        await vi.waitFor(() => {
            const party = { ...PARTY, screenUrl: `${serverUrl()}${PARTY.screenUrl}` };
            expect(received).toEqual([[party]]);
            expect(late.game).toEqual(party);
        });
    });

    it('a player who becomes host after the host left can start the game', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [mario, luigi] = controllers as [ControllerSDK, ControllerSDK];
        const updates = watchPlayers(consoleSdk);
        mario.disconnect();
        vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ isConnected: false }, {}]);
        });
        vi.advanceTimersByTime(PLAYER_GRACE_TIME);
        vi.useRealTimers();
        await vi.waitFor(() => expect(luigi.isHost).toBe(true));

        // Duo needs two players, so the new host picks a game for one
        await selectParty(luigi);

        expect(await codeOf(luigi.startGame())).toBe('RESOLVED');
    });
});

describe('stopping a game with a reason', () => {
    type Ack = { ok: true } | { ok: false; error: { code: string } };

    // Same outcome as `codeOf`, for a raw emit with an acknowledgement
    function ackCode(response: Ack): string {
        return response.ok ? 'RESOLVED' : response.error.code;
    }

    // The payload slot always comes before the acknowledgement, even when nothing is sent
    function emitStop(socket: RawSocket, payload?: unknown): Promise<string> {
        return new Promise((resolve) => {
            socket.emit(ServerEvents.stopGame, payload, (response: Ack) =>
                resolve(ackCode(response)),
            );
        });
    }

    // A raw console and two raw players (the first one is the host) with a game running
    async function runningGame() {
        const console_ = rawSocket();
        const roomCode = await new Promise<string>((resolve) => {
            console_.once(ClientEvents.roomCreated, (data: { roomCode: string }) =>
                resolve(data.roomCode),
            );
            console_.emit(ServerEvents.createRoom);
        });
        const players: number[] = [];
        console_.on(ClientEvents.updatePlayers, (list: unknown[]) => players.push(list.length));

        const host = (await joinRaw(roomCode, 'Player1')).socket;
        const other = (await joinRaw(roomCode, 'Player2')).socket;
        const stopped: unknown[] = [];
        other.on(ClientEvents.gameStopped, (payload: unknown) => stopped.push(payload));

        const start = () =>
            new Promise<string>((resolve) =>
                host.emit(ServerEvents.startGame, null, (response: Ack) =>
                    resolve(ackCode(response)),
                ),
            );
        expect(await start()).toBe('RESOLVED');
        return { console_, host, other, stopped, players, start };
    }

    it('the console stops the game with a reason, everybody goes back to the lobby', async () => {
        const { console_, stopped, players, start } = await runningGame();

        expect(await emitStop(console_, { reason: 'crashed' })).toBe('RESOLVED');

        await vi.waitFor(() => expect(stopped).toEqual([{ reason: 'crashed' }]));
        expect(players.at(-1)).toBe(2);
        expect(await start()).toBe('RESOLVED');
    });

    it('the console stops the game without a payload, the reason is "stopped"', async () => {
        const { console_, stopped } = await runningGame();

        expect(await emitStop(console_)).toBe('RESOLVED');

        await vi.waitFor(() => expect(stopped).toEqual([{ reason: 'stopped' }]));
    });

    it('the console stops the game with an empty object, the reason is "stopped"', async () => {
        const { console_, stopped } = await runningGame();

        expect(await emitStop(console_, {})).toBe('RESOLVED');

        await vi.waitFor(() => expect(stopped).toEqual([{ reason: 'stopped' }]));
    });

    it('an invalid reason from the console is refused and the game keeps running', async () => {
        const { console_, stopped } = await runningGame();

        for (const payload of ['boom', 42, { reason: 'x' }, 'stopped', { reason: 42 }]) {
            expect(await emitStop(console_, payload)).toBe('INVALID_PAYLOAD');
        }
        expect(stopped).toEqual([]);

        expect(await emitStop(console_, { reason: 'timeout' })).toBe('RESOLVED');
        await vi.waitFor(() => expect(stopped).toEqual([{ reason: 'timeout' }]));
    });

    it('the host stops the game without a payload, the reason is "stopped"', async () => {
        const { host, stopped } = await runningGame();

        expect(await emitStop(host)).toBe('RESOLVED');

        await vi.waitFor(() => expect(stopped).toEqual([{ reason: 'stopped' }]));
    });

    it('the host cannot choose another reason than "stopped"', async () => {
        const { host, stopped } = await runningGame();

        expect(await emitStop(host, { reason: 'crashed' })).toBe('INVALID_PAYLOAD');
        expect(stopped).toEqual([]);

        expect(await emitStop(host, { reason: 'stopped' })).toBe('RESOLVED');
    });

    it('a player who is not the host cannot stop the game, whatever the payload', async () => {
        const { other, stopped } = await runningGame();

        expect(await emitStop(other)).toBe('NOT_HOST');
        expect(await emitStop(other, { reason: 'crashed' })).toBe('NOT_HOST');
        expect(stopped).toEqual([]);
    });

    it('the console cannot stop a game in the lobby', async () => {
        const { consoleSdk } = await lobby(2);
        const raw = rawSocket();
        const roomCode = await new Promise<string>((resolve) => {
            raw.once(ClientEvents.roomCreated, (data: { roomCode: string }) =>
                resolve(data.roomCode),
            );
            raw.emit(ServerEvents.createRoom);
        });
        await joinRaw(roomCode, 'Player1');

        expect(await emitStop(raw, { reason: 'crashed' })).toBe('NO_GAME_RUNNING');
        expect(consoleSdk.game).toBeNull();
    });
});
