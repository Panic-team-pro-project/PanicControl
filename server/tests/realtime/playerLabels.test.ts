// Socket flows: player roles and statuses.
import { describe, expect, it, vi } from 'vitest';
import { ControllerSDK } from '../../../sdk/src/index.js';
import type { PlayerState } from '../../../sdk/src/index.js';
import {
    DUO,
    newController,
    watchPlayers,
    collect,
    lobby,
    codeOf,
    serverUrl,
    useSocketServer,
} from './socketHarness.js';

vi.mock('../../src/config.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/config.js')>()),
    maxPlayersPerRoom: 8,
}));

useSocketServer();

describe('roles and statuses', () => {
    it('a role reaches only the player it is given to', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const onHost = collect<[PlayerState]>((cb) => host.onPlayerStateChanged(cb));
        const onOther = collect<[PlayerState]>((cb) => other.onPlayerStateChanged(cb));
        await host.startGame();

        await consoleSdk.setPlayerRole(other.playerId as string, 'wolf');
        // The status is sent after the role: when it arrives, the role message was handled too
        await consoleSdk.setPlayerStatus(host.playerId as string, 'ready');

        await vi.waitFor(() => {
            expect(onOther).toEqual([[{ role: 'wolf', status: null }]]);
            expect(onHost).toEqual([[{ role: null, status: 'ready' }]]);
            expect(other.role).toBe('wolf');
            expect(host.role).toBeNull();
            expect(host.status).toBe('ready');
        });
    });

    it('the console sees roles and statuses in the player list', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const updates = watchPlayers(consoleSdk);
        await host.startGame();

        await consoleSdk.setPlayerRole(other.playerId as string, 'wolf');
        await consoleSdk.setPlayerStatus(other.playerId as string, 'alive');

        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([
                { role: null, status: null },
                { role: 'wolf', status: 'alive' },
            ]);
        });
    });

    it('a role can be removed with null', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        await host.startGame();
        await consoleSdk.setPlayerRole(other.playerId as string, 'wolf');
        await vi.waitFor(() => expect(other.role).toBe('wolf'));

        await consoleSdk.setPlayerRole(other.playerId as string, null);

        await vi.waitFor(() => expect(other.role).toBeNull());
    });

    it('a player who comes back with their player ID gets their role again', async () => {
        const { consoleSdk, roomCode, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const gone = collect<[string]>((cb) => consoleSdk.onDisconnectedUser(cb));
        await host.startGame();
        await consoleSdk.setPlayerRole(other.playerId as string, 'wolf');
        await consoleSdk.setPlayerStatus(other.playerId as string, 'alive');
        other.disconnect();
        await vi.waitFor(() => expect(gone).toHaveLength(1));

        const back = newController();
        await back.reconnectToRoom(roomCode, 'Player2', other.playerId as string);

        await vi.waitFor(() => {
            expect(back.game).toEqual({ ...DUO, screenUrl: `${serverUrl()}${DUO.screenUrl}` });
            expect(back.role).toBe('wolf');
            expect(back.status).toBe('alive');
        });
    });

    it('a role can be given to a player who is away, and is waiting when they come back', async () => {
        const { consoleSdk, roomCode, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const gone = collect<[string]>((cb) => consoleSdk.onDisconnectedUser(cb));
        await host.startGame();
        other.disconnect();
        await vi.waitFor(() => expect(gone).toHaveLength(1));

        await consoleSdk.setPlayerRole(other.playerId as string, 'ghost');
        const back = newController();
        await back.reconnectToRoom(roomCode, 'Player2', other.playerId as string);

        await vi.waitFor(() => expect(back.role).toBe('ghost'));
    });

    it('roles are cleared when the game stops and when a new one starts', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const updates = watchPlayers(consoleSdk);
        await host.startGame();
        await consoleSdk.setPlayerRole(other.playerId as string, 'wolf');
        await vi.waitFor(() => expect(other.role).toBe('wolf'));

        await host.stopGame();
        await host.startGame();

        await vi.waitFor(() => {
            expect(other.role).toBeNull();
            expect(updates.at(-1)).toMatchObject([{ role: null }, { role: null }]);
        });
    });

    it('an invalid role or status is refused', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        await host.startGame();
        const playerId = other.playerId as string;

        expect(await codeOf(consoleSdk.setPlayerRole(playerId, ''))).toBe('INVALID_PAYLOAD');
        expect(await codeOf(consoleSdk.setPlayerRole(playerId, 'x'.repeat(51)))).toBe(
            'INVALID_PAYLOAD',
        );
        expect(await codeOf(consoleSdk.setPlayerStatus(playerId, ''))).toBe('INVALID_PAYLOAD');
        expect(other.role).toBeNull();
    });

    it('a role for an unknown player is refused', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        await (controllers[0] as ControllerSDK).startGame();

        expect(await codeOf(consoleSdk.setPlayerRole('nobody', 'wolf'))).toBe('PLAYER_NOT_FOUND');
    });

    it('a role or a status in the lobby is refused', async () => {
        const { consoleSdk, controllers } = await lobby(1);
        const playerId = (controllers[0] as ControllerSDK).playerId as string;

        expect(await codeOf(consoleSdk.setPlayerRole(playerId, 'wolf'))).toBe('NO_GAME_RUNNING');
        expect(await codeOf(consoleSdk.setPlayerStatus(playerId, 'ready'))).toBe('NO_GAME_RUNNING');
    });
});
