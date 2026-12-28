// Socket flows: browsing the catalogue.
import { describe, expect, it, vi } from 'vitest';
import { ServerEvents } from 'common/events';
import { ControllerSDK } from '../../../sdk/src/index.js';
import type { CatalogueState } from '../../../sdk/src/index.js';
import type { GameManifest } from 'common/gameManifest';
import {
    newConsole,
    newController,
    collect,
    lobby,
    selectParty,
    codeOf,
    joinRaw,
    useSocketServer,
} from './socketHarness.js';

vi.mock('../../src/config.js', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/config.js')>()),
    maxPlayersPerRoom: 8,
}));

useSocketServer();

describe('catalogue', () => {
    it('the console receives the games sorted, with the first one selected', async () => {
        const consoleSdk = newConsole();
        await consoleSdk.createRoom();

        await vi.waitFor(() => {
            expect(consoleSdk.catalogue?.games.map((game) => game.id)).toEqual([
                'duo',
                'party',
                'zeta',
            ]);
            expect(consoleSdk.catalogue?.selectedGameId).toBe('duo');
        });
    });

    it('a console that comes back receives the catalogue again, with the current selection', async () => {
        const firstConsole = newConsole();
        const roomCode = await firstConsole.createRoom();
        const host = newController();
        await host.joinRoom(roomCode, 'Mario');
        await selectParty(host);
        let consoleGone = false;
        host.onConsoleDisconnected(() => (consoleGone = true));
        firstConsole.disconnect();
        await vi.waitFor(() => expect(consoleGone).toBe(true));

        const newConsoleSdk = newConsole();
        const catalogues = collect<[CatalogueState]>((cb) => newConsoleSdk.onCatalogue(cb));
        await newConsoleSdk.reconnectToRoom(roomCode);

        await vi.waitFor(() => {
            expect(catalogues).toHaveLength(1);
            expect(catalogues[0]?.[0].selectedGameId).toBe('party');
            expect(catalogues[0]?.[0].games).toHaveLength(3);
        });
    });

    it('a player who joins is told which game is selected', async () => {
        const { controllers } = await lobby(1);

        await vi.waitFor(() => expect(controllers[0]?.selectedGame?.id).toBe('duo'));
    });

    it('the host moves the selection, the console and every controller follow', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        await vi.waitFor(() => expect(other.selectedGame?.id).toBe('duo'));
        const onConsole = collect<[GameManifest | null]>((cb) =>
            consoleSdk.onCatalogueSelection(cb),
        );
        const onOther = collect<[GameManifest | null]>((cb) => other.onCatalogueSelection(cb));

        host.navigateCatalogue('right');
        await vi.waitFor(() => expect(onConsole.map(([game]) => game?.id)).toEqual(['party']));
        host.navigateCatalogue('right');
        host.navigateCatalogue('left');

        await vi.waitFor(() => {
            expect(onConsole.map(([game]) => game?.id)).toEqual(['party', 'zeta', 'party']);
            expect(onOther.map(([game]) => game?.id)).toEqual(['party', 'zeta', 'party']);
            expect(consoleSdk.catalogue?.selectedGameId).toBe('party');
            expect(other.selectedGame?.id).toBe('party');
        });
    });

    it('the selection does not wrap around the ends of the list', async () => {
        const { consoleSdk, controllers } = await lobby(1);
        const host = controllers[0] as ControllerSDK;
        const onConsole = collect<[GameManifest | null]>((cb) =>
            consoleSdk.onCatalogueSelection(cb),
        );

        host.navigateCatalogue('left');
        host.navigateCatalogue('right');

        await vi.waitFor(() => expect(onConsole.map(([game]) => game?.id)).toEqual(['party']));
    });

    it('navigation from a player who is not the host is ignored', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        const onConsole = collect<[GameManifest | null]>((cb) =>
            consoleSdk.onCatalogueSelection(cb),
        );

        other.navigateCatalogue('right');
        // Same socket, same order: once this answer is back, the navigation has been handled
        await codeOf(other.startGame());
        host.navigateCatalogue('right');

        // If the first navigation had been accepted, the host would land on Zeta
        await vi.waitFor(() => expect(onConsole.map(([game]) => game?.id)).toEqual(['party']));
    });

    it('an invalid direction is ignored', async () => {
        const { consoleSdk, roomCode } = await lobby(0);
        const onConsole = collect<[GameManifest | null]>((cb) =>
            consoleSdk.onCatalogueSelection(cb),
        );
        const { socket } = await joinRaw(roomCode, 'Mario');

        socket.emit(ServerEvents.navigateCatalogue, { direction: 'sideways' });
        socket.emit(ServerEvents.navigateCatalogue, 'right');
        socket.emit(ServerEvents.navigateCatalogue);
        socket.emit(ServerEvents.navigateCatalogue, { direction: 'right' });

        await vi.waitFor(() => expect(onConsole.map(([game]) => game?.id)).toEqual(['party']));
    });

    it('navigation is ignored while a game is running', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const host = controllers[0] as ControllerSDK;
        const onConsole = collect<[GameManifest | null]>((cb) =>
            consoleSdk.onCatalogueSelection(cb),
        );

        await host.startGame();
        host.navigateCatalogue('right');
        await host.stopGame();
        host.navigateCatalogue('right');

        // Only the navigation made back in the lobby counts
        await vi.waitFor(() => expect(onConsole.map(([game]) => game?.id)).toEqual(['party']));
    });
});
