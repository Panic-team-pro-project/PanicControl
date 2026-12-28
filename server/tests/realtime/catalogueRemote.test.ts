// Socket flows: the host drives the buttons of the selected catalogue card from the phone.
import { describe, expect, it, vi } from 'vitest';
import { ServerEvents } from 'common/events';
import type { CatalogueCommandEvent, CatalogueFocus } from '../../../sdk/src/index.js';
import type { ConsoleSDK, ControllerSDK } from '../../../sdk/src/index.js';
import { codeOf, collect, joinRaw, lobby, selectParty, useSocketServer } from './socketHarness.js';

useSocketServer();

// No ack on this event: a server ping on the same socket returns once it has been handled
async function setConsoleAccount(consoleSdk: ConsoleSDK, signedIn: boolean): Promise<void> {
    consoleSdk.setAccountSignedIn(signedIn);
    await consoleSdk.measureServerLatency();
}

describe('catalogue remote', () => {
    it('up and down move the focus inside the card, left and right reset it', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        await selectParty(host);
        await setConsoleAccount(consoleSdk, true);
        const onConsole = collect<[unknown, CatalogueFocus]>((cb) =>
            consoleSdk.onCatalogueSelection(cb),
        );

        host.navigateCatalogue('down');
        host.navigateCatalogue('down');
        host.navigateCatalogue('down');
        host.navigateCatalogue('down');
        await vi.waitFor(() =>
            expect(onConsole.map(([, focus]) => focus)).toEqual([
                'achievements',
                'favorite',
                'leaderboard',
            ]),
        );
        await vi.waitFor(() => expect(other.catalogueFocus).toBe('leaderboard'));

        host.navigateCatalogue('right');
        await vi.waitFor(() => {
            expect(host.selectedGame?.id).toBe('zeta');
            expect(host.catalogueFocus).toBe('game');
        });
    });

    it('without a signed-in console, only the achievements are reachable', async () => {
        const { consoleSdk, controllers } = await lobby(1);
        const host = controllers[0] as ControllerSDK;
        await selectParty(host);
        const onConsole = collect<[unknown, CatalogueFocus]>((cb) =>
            consoleSdk.onCatalogueSelection(cb),
        );

        host.navigateCatalogue('down');
        host.navigateCatalogue('down');
        host.navigateCatalogue('up');

        await vi.waitFor(() =>
            expect(onConsole.map(([, focus]) => focus)).toEqual(['achievements', 'game']),
        );
    });

    it('relays OK and Back to the console with the game and the focus', async () => {
        const { consoleSdk, controllers } = await lobby(2);
        const [host, other] = controllers as [ControllerSDK, ControllerSDK];
        await setConsoleAccount(consoleSdk, true);
        const commands = collect<[CatalogueCommandEvent]>((cb) =>
            consoleSdk.onCatalogueCommand(cb),
        );

        other.sendCatalogueCommand('activate');
        await codeOf(other.startGame());
        host.navigateCatalogue('down');
        await vi.waitFor(() => expect(host.catalogueFocus).toBe('favorite'));
        host.sendCatalogueCommand('activate');
        host.sendCatalogueCommand('back');

        await vi.waitFor(() =>
            expect(commands.map(([event]) => event)).toEqual([
                { command: 'activate', gameId: 'duo', focus: 'favorite' },
                { command: 'back', gameId: 'duo', focus: 'favorite' },
            ]),
        );
    });

    it('moves the focus back to the game when the console signs out', async () => {
        const { consoleSdk, controllers } = await lobby(1);
        const host = controllers[0] as ControllerSDK;
        await setConsoleAccount(consoleSdk, true);
        host.navigateCatalogue('down');
        await vi.waitFor(() => expect(host.catalogueFocus).toBe('favorite'));

        await setConsoleAccount(consoleSdk, false);

        await vi.waitFor(() => expect(host.catalogueFocus).toBe('game'));
    });

    it('ignores a console account state sent by a player and invalid commands', async () => {
        const { consoleSdk, roomCode } = await lobby(0);
        const commands = collect<[CatalogueCommandEvent]>((cb) =>
            consoleSdk.onCatalogueCommand(cb),
        );
        const { socket } = await joinRaw(roomCode, 'Mario');
        const focuses = collect<[unknown, CatalogueFocus]>((cb) =>
            consoleSdk.onCatalogueSelection(cb),
        );

        socket.emit(ServerEvents.setConsoleAccount, { signedIn: true });
        socket.emit(ServerEvents.catalogueCommand, { command: 'start' });
        socket.emit(ServerEvents.catalogueCommand, 'activate');
        socket.emit(ServerEvents.navigateCatalogue, { direction: 'down' });
        socket.emit(ServerEvents.catalogueCommand, { command: 'back' });

        // Duo has no achievements and the console never signed in: the focus cannot move
        await vi.waitFor(() => expect(commands.map(([event]) => event.command)).toEqual(['back']));
        expect(focuses).toEqual([]);
    });
});
